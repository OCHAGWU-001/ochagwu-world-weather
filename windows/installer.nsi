
Unicode True
!include "MUI2.nsh"
!define APPNAME "OCHAGWU World Weather"
!define EXENAME "OchagwuWorldWeather.exe"
!define VERSION "1.7.0"
Name "${APPNAME}"
OutFile "/home/hatch/workspace/your_files/OchagwuWorldWeather-Setup.exe"
InstallDir "$PROGRAMFILES64\OCHAGWU World Weather"
InstallDirRegKey HKLM "Software\Isaac Ochagwu Ijachi\${APPNAME}" "InstallDir"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
VIProductVersion "1.7.0.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "CompanyName" "Isaac Ochagwu Ijachi"
VIAddVersionKey "FileDescription" "${APPNAME} Setup"
VIAddVersionKey "FileVersion" "1.7.0"
VIAddVersionKey "LegalCopyright" "© 2026 Isaac Ochagwu Ijachi"
!define MUI_ICON "/tmp/installers/OchagwuWorldWeather.ico"
!define MUI_UNICON "/tmp/installers/OchagwuWorldWeather.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Welcome to ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "Welcome to OCHAGWU World Weather!\r\n\r\nBeautiful live weather for cities across the world, with forecasts you can check at a glance.\r\n\r\nThis setup wizard will install OCHAGWU World Weather on your computer in just a few moments. You can choose a desktop shortcut on the next screens so the app is always one click away.\r\n\r\nDeveloped with pride by Isaac Ochagwu Ijachi.\r\nThank you for choosing our app — we hope you enjoy it!\r\n\r\nClick Next to continue, or Cancel to exit Setup."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "Welcome aboard!"
!define MUI_FINISHPAGE_TEXT "${APPNAME} has been installed successfully.\r\n\r\nThank you for choosing an app by Isaac Ochagwu Ijachi. We hope you enjoy every moment with it!\r\n\r\nClick Finish to close Setup."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXENAME}"
!define MUI_FINISHPAGE_RUN_TEXT "Launch ${APPNAME} now"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!define MUI_UNFINISHPAGE_TEXT "${APPNAME} has been removed from your computer. Thank you for using our app — we hope to welcome you back soon. — Isaac Ochagwu Ijachi"
!insertmacro MUI_UNPAGE_FINISH
!insertmacro MUI_LANGUAGE "English"
Section "${APPNAME} (required)" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  File "/home/hatch/workspace/your_files/OchagwuWorldWeather.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKLM "Software\Isaac Ochagwu Ijachi\${APPNAME}" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "DisplayName" "${APPNAME}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "DisplayIcon" "$INSTDIR\${EXENAME}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "Publisher" "Isaac Ochagwu Ijachi"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "DisplayVersion" "${VERSION}"
SectionEnd
Section "Desktop shortcut" SecDesktop
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\${EXENAME}" 0
SectionEnd
Section "Start Menu shortcut" SecStart
  CreateDirectory "$SMPROGRAMS\Isaac Ochagwu Ijachi"
  CreateShortcut "$SMPROGRAMS\Isaac Ochagwu Ijachi\${APPNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\${EXENAME}" 0
SectionEnd
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} "Install ${APPNAME} by Isaac Ochagwu Ijachi."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "Create a shortcut on your Desktop for quick access. Recommended."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStart} "Create a shortcut in the Start Menu under Isaac Ochagwu Ijachi."
!insertmacro MUI_FUNCTION_DESCRIPTION_END
Section "Uninstall"
  Delete "$DESKTOP\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\Isaac Ochagwu Ijachi\${APPNAME}.lnk"
  RMDir "$SMPROGRAMS\Isaac Ochagwu Ijachi"
  Delete "$INSTDIR\${EXENAME}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}"
  DeleteRegKey HKLM "Software\Isaac Ochagwu Ijachi\${APPNAME}"
SectionEnd
