import UIKit
import WebKit

/// A thin, long-lived WKWebView around anton.app. The Amethyst panel is injected
/// before the app's own scripts so it can read the live level player objects.
///
/// Stream proof: UIKit tells us when the screen is captured (`isCaptured`,
/// including Apple Classroom and QuickTime/AirPlay on the student device) and
/// when the app leaves the foreground. Both events are forwarded to the page,
/// which blanks itself before a frame is composited, and the native chrome
/// hides too. A privacy scrim covers the app switcher snapshot.
final class MainViewController: UIViewController {

    private let webView: WKWebView
    private let progress = UIProgressView(progressViewStyle: .bar)
    private let backButton = UIButton(type: .system)
    private let forwardButton = UIButton(type: .system)
    private let reloadButton = UIButton(type: .system)
    private let homeButton = UIButton(type: .system)
    private let titleButton = UIButton(type: .system)

    private var toolbar: UIVisualEffectView!
    private var toolbarHeight: NSLayoutConstraint!
    private var privacyScrim: UIVisualEffectView!
    private var streamProof = true
    private var hideBarRequested = false
    private var statusBarHidden = false

    /// The title is the hidden panel switch: five quick taps toggle the Amethyst
    /// panel, a single tap still opens the small navigation sheet. The sheet is
    /// deferred briefly so a five-tap burst never presents it mid-sequence.
    private var titleTapTimes: [Date] = []
    private var titleMenuWork: DispatchWorkItem?

    /// One wrapper, several sites. The injector is host-guarded, so the ANTON
    /// script only mounts on anton.app, the Kahoot script only on kahoot.it
    /// and the Quizlet script only on quizlet.com / quizlet.live, whichever
    /// page the web view is on.
    private enum Site: String {
        case anton
        case kahoot
        case quizlet

        var home: URL {
            switch self {
            case .anton: return URL(string: "https://anton.app/")!
            case .kahoot: return URL(string: "https://kahoot.it/")!
            case .quizlet: return URL(string: "https://quizlet.com/")!
            }
        }

        var label: String { rawValue }

        var hosts: [String] {
            switch self {
            case .anton: return ["anton.app"]
            case .kahoot: return ["kahoot.it", "play.kahoot.it", "create.kahoot.it"]
            case .quizlet: return ["quizlet.com", "quizlet.live"]
            }
        }
    }

    /// resource name → hosts for the sites this build carries
    private static func injectors(in sites: [Site]) -> [(String, [String])] {
        sites.map { site in
            switch site {
            case .anton: return ("Anton", Site.anton.hosts)
            case .kahoot: return ("AmethystKahoot", Site.kahoot.hosts)
            case .quizlet: return ("AmethystQuizlet", Site.quizlet.hosts)
            }
        }
    }

    private static let siteKey = "amethyst.site"

    /// The build decides which sites it carries: the unified Amethyst IPA has
    /// all three, each single-site IPA only its own. Values come from
    /// Info.plist so the targets share one view controller.
    private struct AppConfig {
        let sites: [Site]
        let defaultSite: Site
        let name: String

        static func fromBundle() -> AppConfig {
            let raw = (Bundle.main.object(forInfoDictionaryKey: "AMETHYST_SITES") as? String) ?? "anton,kahoot,quizlet"
            let parsed = raw
                .split(separator: ",")
                .compactMap { Site(rawValue: String($0).trimmingCharacters(in: .whitespaces)) }
            let sites = parsed.isEmpty ? [.anton, .kahoot, .quizlet] : parsed
            let fallback = sites[0]
            let wanted = (Bundle.main.object(forInfoDictionaryKey: "AMETHYST_DEFAULT_SITE") as? String)
                .flatMap { Site(rawValue: $0) } ?? fallback
            let def = sites.contains(wanted) ? wanted : fallback
            let name = (Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String)
                ?? (def == .kahoot ? "Kahoot" : def == .quizlet ? "Quizlet" : "amethyst")
            return AppConfig(sites: sites, defaultSite: def, name: name)
        }
    }

    private let config: AppConfig
    private var site: Site = .anton

    override init(nibName nibNameOrNil: String?, bundle nibBundleOrNil: Bundle?) {
        config = AppConfig.fromBundle()
        if config.sites.count > 1,
           let saved = UserDefaults.standard.string(forKey: Self.siteKey),
           let restored = Site(rawValue: saved),
           config.sites.contains(restored) {
            site = restored
        } else {
            site = config.defaultSite
        }

        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        configuration.defaultWebpagePreferences.preferredContentMode = .mobile
        configuration.websiteDataStore = .default()

        // Force English everywhere: ANTON picks its UI language from
        // navigator.language and localStorage.deviceGuiLanguage, so override
        // both before any page script runs.
        let languageScript = WKUserScript(
            source: Self.englishScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        configuration.userContentController.addUserScript(languageScript)

        for (resource, hosts) in Self.injectors(in: config.sites) {
            guard let source = Self.loadInjection(resource) else { continue }
            let script = WKUserScript(
                source: Self.hostGuard(hosts: hosts, body: source),
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            )
            configuration.userContentController.addUserScript(script)
        }

        let handler = WeakScriptMessageHandler()
        configuration.userContentController.add(handler, name: "antonNative")
        MainViewController.keepHandler = handler

        self.webView = WKWebView(frame: .zero, configuration: configuration)
        super.init(nibName: nibNameOrNil, bundle: nibBundleOrNil)
        handler.delegate = self
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    /// The user content controller retains its handler. Keep one weak proxy for
    /// the whole process so repeated controllers never pile up.
    private static var keepHandler: WeakScriptMessageHandler?

    private static let englishScript = """
    (function () {
      try {
        Object.defineProperty(navigator, 'language', { get: function () { return 'en-US'; }, configurable: true });
        Object.defineProperty(navigator, 'languages', { get: function () { return ['en-US', 'en']; }, configurable: true });
      } catch (e) {}
      try { localStorage.setItem('deviceGuiLanguage', 'en_us'); } catch (e) {}
      try {
        var mark = function () { if (document.documentElement) document.documentElement.lang = 'en'; };
        mark();
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mark, { once: true });
      } catch (e) {}
      try {
        var origFetch = window.fetch;
        if (typeof origFetch === 'function') {
          window.fetch = function (input, init) {
            try {
              var headers = new Headers((init && init.headers) || (input && input.headers) || {});
              if (!headers.has('Accept-Language')) headers.set('Accept-Language', 'en-US,en;q=0.9');
              var merged = {};
              if (init) { for (var k in init) { if (Object.prototype.hasOwnProperty.call(init, k)) merged[k] = init[k]; } }
              merged.headers = headers;
              init = merged;
            } catch (e) {}
            return origFetch.call(this, input, init);
          };
        }
      } catch (e) {}
      try {
        var XP = XMLHttpRequest.prototype;
        var origOpen = XP.open;
        XP.open = function () {
          var req = this;
          var result = origOpen.apply(req, arguments);
          try { req.setRequestHeader('Accept-Language', 'en-US,en;q=0.9'); } catch (e) {}
          return result;
        };
      } catch (e) {}
    })();
    """

    private static func englishRequest(_ url: URL) -> URLRequest {
        var request = URLRequest(url: url)
        request.setValue("en-US,en;q=0.9", forHTTPHeaderField: "Accept-Language")
        return request
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground

        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .automatic
        webView.isOpaque = false
        webView.backgroundColor = .systemBackground

        let bar = makeToolbar()
        toolbar = bar
        view.addSubview(webView)
        view.addSubview(bar)
        view.addSubview(progress)
        view.addSubview(makeScrim())

        [bar, webView, progress].forEach { $0.translatesAutoresizingMaskIntoConstraints = false }

        let guide = view.safeAreaLayoutGuide
        toolbarHeight = bar.heightAnchor.constraint(equalToConstant: 42)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: guide.bottomAnchor),

            bar.topAnchor.constraint(equalTo: guide.topAnchor, constant: 6),
            bar.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 10),
            bar.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -10),
            toolbarHeight,

            progress.topAnchor.constraint(equalTo: view.topAnchor),
            progress.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            progress.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            progress.heightAnchor.constraint(equalToConstant: 2)
        ])

        webView.addObserver(self, forKeyPath: #keyPath(WKWebView.estimatedProgress),
                            options: [.new], context: nil)
        observeSystemEvents()
        updateBarVisibility(animated: false)
        loadHome()
    }

    deinit {
        titleMenuWork?.cancel()
        webView.removeObserver(self, forKeyPath: #keyPath(WKWebView.estimatedProgress))
        webView.stopLoading()
        webView.navigationDelegate = nil
        webView.uiDelegate = nil
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "antonNative")
        NotificationCenter.default.removeObserver(self)
        UIApplication.shared.isIdleTimerDisabled = false
    }

    override var prefersStatusBarHidden: Bool { statusBarHidden }

    override var preferredStatusBarUpdateAnimation: UIStatusBarAnimation { .fade }

    // MARK: - UI

    private func makeToolbar() -> UIVisualEffectView {
        let blur = UIBlurEffect(style: .systemThinMaterial)
        let bar = UIVisualEffectView(effect: blur)
        bar.layer.cornerRadius = 13
        bar.layer.cornerCurve = .continuous
        bar.clipsToBounds = true
        bar.layer.borderWidth = 0.5
        bar.layer.borderColor = UIColor.separator.withAlphaComponent(0.55).cgColor

        [backButton, forwardButton, homeButton, reloadButton].forEach { button in
            button.tintColor = .label
            button.setPreferredSymbolConfiguration(
                UIImage.SymbolConfiguration(pointSize: 14, weight: .semibold), forImageIn: .normal)
        }
        backButton.setImage(UIImage(systemName: "chevron.backward"), for: .normal)
        forwardButton.setImage(UIImage(systemName: "chevron.forward"), for: .normal)
        homeButton.setImage(UIImage(systemName: "house"), for: .normal)
        reloadButton.setImage(UIImage(systemName: "arrow.clockwise"), for: .normal)
        reloadButton.setPreferredSymbolConfiguration(
            UIImage.SymbolConfiguration(pointSize: 14, weight: .semibold), forImageIn: .normal)

        backButton.addTarget(self, action: #selector(goBack), for: .touchUpInside)
        forwardButton.addTarget(self, action: #selector(goForward), for: .touchUpInside)
        homeButton.addTarget(self, action: #selector(goHome), for: .touchUpInside)
        reloadButton.addTarget(self, action: #selector(reload), for: .touchUpInside)

        titleButton.setTitle(titleText, for: .normal)
        titleButton.setTitleColor(.label, for: .normal)
        titleButton.titleLabel?.font = .systemFont(ofSize: 13, weight: .heavy)
        titleButton.addTarget(self, action: #selector(titleTapped), for: .touchUpInside)
        titleButton.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)

        let stack = UIStackView(arrangedSubviews: [
            backButton, forwardButton, titleButton, homeButton, reloadButton
        ])
        stack.axis = .horizontal
        stack.alignment = .center
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        bar.contentView.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: bar.contentView.leadingAnchor, constant: 14),
            stack.trailingAnchor.constraint(equalTo: bar.contentView.trailingAnchor, constant: -14),
            stack.centerYAnchor.constraint(equalTo: bar.contentView.centerYAnchor),
            backButton.widthAnchor.constraint(equalToConstant: 26),
            forwardButton.widthAnchor.constraint(equalToConstant: 26),
            homeButton.widthAnchor.constraint(equalToConstant: 26),
            reloadButton.widthAnchor.constraint(equalToConstant: 26)
        ])
        return bar
    }

    private func makeScrim() -> UIVisualEffectView {
        let scrim = UIVisualEffectView(effect: UIBlurEffect(style: .systemChromeMaterial))
        scrim.frame = view.bounds
        scrim.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        scrim.isHidden = true
        scrim.alpha = 0
        privacyScrim = scrim
        return scrim
    }

    private static func loadInjection(_ name: String) -> String? {
        guard let url = Bundle.main.url(forResource: name, withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8) else {
            return nil
        }
        return source
    }

    /// Wrap an injector so it only runs on the hosts it was built for. Both
    /// scripts are registered at document start; the page decides which one
    /// mounts.
    private static func hostGuard(hosts: [String], body: String) -> String {
        let list = hosts.map { "\"\($0)\"" }.joined(separator: ", ")
        return """
        (function () {
          var hosts = [\(list)];
          var host = location.hostname;
          var ok = hosts.some(function (entry) {
            return host === entry || host.slice(-(entry.length + 1)) === "." + entry;
          });
          if (!ok) return;
        \(body)
        })();
        """
    }

    // MARK: - System events

    private func observeSystemEvents() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(captureChanged),
                           name: UIScreen.capturedDidChangeNotification, object: nil)
        center.addObserver(self, selector: #selector(screenshotTaken),
                           name: UIApplication.userDidTakeScreenshotNotification, object: nil)
        center.addObserver(self, selector: #selector(appBackgrounded),
                           name: UIApplication.willResignActiveNotification, object: nil)
        center.addObserver(self, selector: #selector(appForegrounded),
                           name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    /// True when another device or service can see this screen. Classroom,
    /// QuickTime, AirPlay and ReplayKit all report through `isCaptured`;
    /// mirrored sessions are added as a second signal where the SDK exposes it.
    private var screenIsCaptured: Bool {
        if UIScreen.main.isCaptured { return true }
        if #available(iOS 18.0, *) {
            if UIScreen.main.mirrored != nil { return true }
        }
        return false
    }

    @objc private func captureChanged() {
        pushCaptureState()
        updateBarVisibility(animated: true)
    }

    @objc private func screenshotTaken() {
        sendToJS("window.__antonNative && window.__antonNative({type:'screenshot'})")
    }

    @objc private func appBackgrounded() {
        showScrim()
        sendToJS("window.__antonNative && window.__antonNative({type:'background',hidden:true})")
    }

    @objc private func appForegrounded() {
        hideScrim()
        sendToJS("window.__antonNative && window.__antonNative({type:'background',hidden:false})")
        pushCaptureState()
    }

    private func showScrim() {
        privacyScrim.isHidden = false
        privacyScrim.alpha = 0
        UIView.animate(withDuration: 0.12) { self.privacyScrim.alpha = 1 }
    }

    private func hideScrim() {
        UIView.animate(withDuration: 0.18, animations: {
            self.privacyScrim.alpha = 0
        }, completion: { _ in
            self.privacyScrim.isHidden = true
        })
    }

    private func pushCaptureState() {
        let captured = screenIsCaptured
        sendToJS("window.__antonNative && window.__antonNative({type:'capture',captured:\(captured)})")
    }

    private func updateBarVisibility(animated: Bool) {
        let hidden = hideBarRequested || (streamProof && screenIsCaptured)
        let apply = {
            self.toolbar.isHidden = hidden
            self.progress.isHidden = hidden || self.webView.estimatedProgress >= 1
            self.toolbarHeight.constant = hidden ? 0 : 42
            self.toolbar.alpha = hidden ? 0 : 1
            self.statusBarHidden = hidden
            self.setNeedsStatusBarAppearanceUpdate()
        }
        if animated {
            UIView.animate(withDuration: 0.2, animations: apply)
        } else {
            apply()
        }
    }

    // MARK: - Native messages

    func handle(message: [String: Any]) {
        guard let type = message["type"] as? String else { return }
        switch type {
        case "haptic":
            haptic(style: message["style"] as? String ?? "light")
        case "chrome", "setMode":
            if let proof = message["streamProof"] as? Bool { streamProof = proof }
            if let hide = message["hideBar"] as? Bool { hideBarRequested = hide }
            if let hidden = message["hidden"] as? Bool, message["stealth"] != nil {
                hideBarRequested = hidden
            }
            updateBarVisibility(animated: true)
        case "wake":
            UIApplication.shared.isIdleTimerDisabled = message["on"] as? Bool ?? false
        case "probe":
            pushCaptureState()
            sendToJS("window.__antonNative && window.__antonNative({type:'background',hidden:\(!isViewLoaded || view.window == nil)})")
        default:
            break
        }
    }

    private func haptic(style: String) {
        switch style {
        case "success":
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            return
        case "warning":
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
            return
        default:
            break
        }
        let generator: UIImpactFeedbackGenerator
        switch style {
        case "heavy": generator = UIImpactFeedbackGenerator(style: .heavy)
        case "medium": generator = UIImpactFeedbackGenerator(style: .medium)
        default: generator = UIImpactFeedbackGenerator(style: .light)
        }
        generator.prepare()
        generator.impactOccurred()
    }

    private func sendToJS(_ script: String) {
        DispatchQueue.main.async { [weak self] in
            self?.webView.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    // MARK: - Navigation

    private func loadHome() {
        webView.load(Self.englishRequest(site.home))
    }

    private var titleText: String {
        config.sites.count > 1 ? "\(site.label) ▾" : config.name
    }

    private func switchSite(to next: Site) {
        guard config.sites.contains(next) else { return }
        site = next
        UserDefaults.standard.set(next.rawValue, forKey: Self.siteKey)
        titleButton.setTitle(titleText, for: .normal)
        loadHome()
    }

    @objc private func goBack() {
        if webView.canGoBack { webView.goBack() }
    }

    @objc private func goForward() {
        if webView.canGoForward { webView.goForward() }
    }

    @objc private func goHome() {
        loadHome()
    }

    @objc private func reload() {
        if webView.url == nil { loadHome() } else { webView.reload() }
    }

    @objc private func titleTapped() {
        let now = Date()
        titleTapTimes = titleTapTimes.filter { now.timeIntervalSince($0) < 1.4 }
        titleTapTimes.append(now)
        titleMenuWork?.cancel()

        if titleTapTimes.count >= 5 {
            titleTapTimes.removeAll()
            sendToJS("(window.__amethyst && window.__amethyst.toggle()); " +
                     "(window.__amethystKahoot && window.__amethystKahoot.toggle()); " +
                     "(window.__amethystQuizlet && window.__amethystQuizlet.toggle());")
            haptic(style: "medium")
            return
        }

        let work = DispatchWorkItem { [weak self] in
            guard let self = self else { return }
            self.titleTapTimes.removeAll()
            self.showMenu()
        }
        titleMenuWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45, execute: work)
    }

    @objc private func showMenu() {
        let sheet = UIAlertController(title: config.name, message: nil, preferredStyle: .actionSheet)
        if config.sites.count > 1 {
            for other in config.sites where other != site {
                sheet.addAction(UIAlertAction(title: "Open \(other.label)", style: .default) { [weak self] _ in
                    self?.switchSite(to: other)
                })
            }
        }
        sheet.addAction(UIAlertAction(title: "Reload", style: .default) { [weak self] _ in self?.reload() })
        sheet.addAction(UIAlertAction(title: "Home", style: .default) { [weak self] _ in self?.loadHome() })
        sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel))
        if let pop = sheet.popoverPresentationController {
            pop.sourceView = titleButton
            pop.sourceRect = titleButton.bounds
        }
        present(sheet, animated: true)
    }

    private func updateButtons() {
        backButton.isEnabled = webView.canGoBack
        forwardButton.isEnabled = webView.canGoForward
        backButton.alpha = webView.canGoBack ? 1 : 0.28
        forwardButton.alpha = webView.canGoForward ? 1 : 0.28
    }

    override func observeValue(
        forKeyPath keyPath: String?,
        of object: Any?,
        change: [NSKeyValueChangeKey: Any]?,
        context: UnsafeMutableRawPointer?
    ) {
        if keyPath == #keyPath(WKWebView.estimatedProgress) {
            let value = Float(webView.estimatedProgress)
            progress.setProgress(value, animated: value < 1)
            progress.isHidden = toolbar.isHidden || value >= 1
        } else {
            super.observeValue(forKeyPath: keyPath, of: object, change: change, context: context)
        }
    }
}

// MARK: - WKNavigationDelegate

extension MainViewController: WKNavigationDelegate {

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        updateButtons()
        progress.isHidden = toolbar.isHidden
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        updateButtons()
        progress.setProgress(1, animated: false)
        progress.isHidden = true
        injectIfNeeded()
        pushCaptureState()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        updateButtons()
        progress.isHidden = true
        if isCancelledNavigation(error) { return }
        showLoadError(error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        updateButtons()
        progress.isHidden = true
        if isCancelledNavigation(error) { return }
        showLoadError(error)
    }

    /// NSURLErrorCancelled (-999) and frameLoadInterruptedByPolicyChange are
    /// normal WebKit noise: SPA route changes, settings sheets and redirects
    /// cancel an in-flight navigation without anything actually failing.
    private func isCancelledNavigation(_ error: Error) -> Bool {
        let ns = error as NSError
        if ns.domain == NSURLErrorDomain && ns.code == -999 { return true }
        // WKError.frameLoadInterruptedByPolicyChange (102) — a redirect or
        // scheme switch cut the load short; nothing failed.
        if ns.domain == "WKErrorDomain" && ns.code == 102 { return true }
        if ns.domain == "WebKitErrorDomain" && ns.code == 102 { return true }
        return false
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }
        if let scheme = url.scheme?.lowercased(),
           !["http", "https", "about", "blob", "data", "file"].contains(scheme) {
            UIApplication.shared.open(url, options: [:], completionHandler: nil)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    private func injectIfNeeded() {
        // The user scripts already ran at document start. This is a belt-and-braces
        // re-injection for WebKit's back/forward cache restores; both injectors are
        // idempotent and return early if they are already mounted.
        webView.evaluateJavaScript(Self.englishScript, completionHandler: nil)
        for (resource, hosts) in Self.injectors(in: config.sites) {
            guard let source = Self.loadInjection(resource) else { continue }
            webView.evaluateJavaScript(Self.hostGuard(hosts: hosts, body: source), completionHandler: nil)
        }
    }

    private func showLoadError(_ error: Error) {
        let alert = UIAlertController(
            title: "Could not load the page",
            message: error.localizedDescription,
            preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: "Retry", style: .default) { [weak self] _ in
            self?.loadHome()
        })
        alert.addAction(UIAlertAction(title: "Close", style: .cancel))
        present(alert, animated: true)
    }
}

// MARK: - WKUIDelegate

extension MainViewController: WKUIDelegate {

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if navigationAction.targetFrame == nil {
            var request = navigationAction.request
            request.setValue("en-US,en;q=0.9", forHTTPHeaderField: "Accept-Language")
            webView.load(request)
        }
        return nil
    }

    @available(iOS 15.0, *)
    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        decisionHandler(.grant)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptTextInputPanelWithPrompt prompt: String,
        defaultText: String?,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (String?) -> Void
    ) {
        let alert = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        alert.addTextField { field in field.text = defaultText }
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in
            completionHandler(alert.textFields?.first?.text)
        })
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in
            completionHandler(nil)
        })
        present(alert, animated: true)
    }
}

// MARK: - Message proxy

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: MainViewController?

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        guard let body = message.body as? [String: Any] else { return }
        delegate?.handle(message: body)
    }
}
