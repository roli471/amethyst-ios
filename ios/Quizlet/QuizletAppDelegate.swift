import UIKit

/// Entry point for the Quizlet-only IPA. The unified Amethyst build keeps
/// `AppDelegate`; this target excludes that file in project.yml and boots the
/// same view controller with `AMETHYST_SITES=quizlet` from its Info.plist.
@main
final class QuizletAppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = MainViewController()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}
