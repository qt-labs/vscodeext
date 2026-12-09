# Change Log

## 0.1.5 (Dec 2, 2026)

🎉 **Added**

- Sign in to the Qt Account in the browser with OpenID Connect
- Create a Qt Account on the Create Account tab of the browser sign-in, which signs the new account in
- Sign in with a personal access token for windowless use
- Ask for the Qt Account credentials again in the browser after a sign-out, so that another account can sign in
- Pick up logins and logouts made by other Qt tools from the shared Qt.ini
- Offer to sign in when the Qt Software Management Service has no valid Qt Account credentials
- Show the account and the browser sign-in progress in the walkthrough (waiting, stalled, failed, signed in with privacy opt-ins)
- Add usage data and crash dump opt-ins to the walkthrough, off until the user enables them, and forward the usage data opt-in to the Qt Software Management Service as its telemetry setting
- Add the Installed Packages view, which lists the installation root and the installed Qt versions with what they are built for, for example "MSVC 2022 x86_64"
- Remove an installed Qt version, or one of its builds, from the Installed Packages view through the Qt Software Management Service, after one short confirmation
- Delete the installation folder when the last Qt version in it is removed
- Add the `qt-sm.autoRemoveUnneeded` setting, on by default: a removal also takes the packages that nothing else needs any more
- Show the progress of a running install or removal in the Installed Packages view, with a button to cancel a download
- Add an accept checkbox to the License Agreement panel and move the focus to Continue once it is ticked, so that pressing Enter twice accepts the agreements
- Tell where Qt was installed after an install and offer to open the Qt panel or, when the walkthrough is not the active editor, to start the walkthrough
- Add a feedback view and the "SM: Share Feedback" command, which open the beta survey
- Share the installed MinGW toolchains with the Qt Core and Qt C++ extensions, so that projects build against the MinGW builds of Qt
- Start the elevated helper when the Qt Software Management Service needs administrator rights

⚠️ **Changed**

- Rename the extension to "Qt Software Management (Beta)" and change the default installation path to `~/QtBeta`
- Require Qt Core and Qt C++ 1.17.2, and update older ones to their pre-release when the extension activates
- Update the walkthrough to the "Install Qt" design
- Show Sign In, Forgot Password, Use a Personal Access Token and Create Account buttons in the Qt Account view
- Store the Qt Account credentials in the shared Qt.ini that the Qt Software Management Service reads and renews
- Follow the updated service protocol: identify the extension with every request, show package display names, and keep quiet when the user declines a license agreement
- Name the installation root in every service request instead of storing it in the service, which keeps no installation root any more, and check a new installation path with the service before saving it
- Follow the installation layout of the service, which installs every product into a folder per version below the folder of its vendor
- Start the Qt Software Management Service when the extension activates, without blocking the activation
- Show what a Qt version is built for in the list of packages to install, and list the newest version first
- Install the MSVC build with "Get latest Qt Framework" on Windows, where a Qt version is available once per compiler
- Do not offer the LLVM-MinGW builds of Qt, because the Qt Software Management Service has no LLVM-MinGW compiler to install with them
- Sort the license agreements alphabetically

🐞 **Fixed**

- Keep "Get latest Qt Framework" disabled after a reload when the latest version is installed
- Install the latest version with "Get latest Qt Framework" instead of the newest version that is not installed yet
- Offer a Qt version that is installed for one compiler for the other compilers too
- Register Qt versions built with MinGW with the Qt extensions after an install
- Find the socket of the Qt Software Management Service when the path of the temporary directory is too long for a Unix socket

🗑️ **Removed**

- Remove the email and password login and the `@qt.io` alpha allow list, the login server controls access now

## 0.1.4 (Aug 4, 2026)

🎉 **Added**

- Allow the `theqtcompany.com` domain to access the alpha version
- Add a "Reset password" button to the walkthrough sign-in step

⚠️ **Changed**

- Prefill the login email prompt with the last attempted address on retry
- Show a readable message with a "Reset Password" action for invalid credentials
- Hide "Reset walkthrough" when there is no progress and "Mark Done" once done

## 0.1.3 (Jun 25, 2026)

🎉 **Added**

- Show the themed Qt icon on the Get Started walkthrough tab

⚠️ **Changed**

- Restrict alpha access to `@qt.io` Qt Account emails
- Include the installed version in the install success message

🐞 **Fixed**

- Fix the walkthrough growing unbounded instead of scrolling
- Enable "Get latest Qt Framework" when the latest version is not installed

## 0.1.2 (Jun 24, 2026)

🎉 **Added**

- Add a custom walkthrough

⚠️ **Changed**

- Rename the extension from `qt-sms` to `qt-sm`
- Rename commands to use the `SM` prefix instead of `SMS`

🐞 **Fixed**

- Refresh the walkthrough when the installation root is removed

## 0.1.1 (Jun 5, 2026)

🐞 **Fixed**

- Install Qt extensions as pre-release in walkthrough to avoid inconsistency

## 0.1.0 (Jun 5, 2026)

🎉 **Added**

- Initial release
- Search available Qt packages
- List installed Qt packages
- Install Qt packages
- Walkthrough
