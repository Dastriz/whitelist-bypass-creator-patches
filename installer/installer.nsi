Unicode true

!include "MUI2.nsh"
!include "FileFunc.nsh"

!define APPNAME "Whitelist Bypass Creator"
!define APPEXE "WhitelistBypass Creator.exe"
!define COMPANY "Whitelist Bypass"
!define VERSION "0.5.4"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\WhitelistBypassCreator"
!define APPKEY "Software\WhitelistBypassCreator"
!define ROOT "${__FILEDIR__}\.."
!ifndef APP_DIR
  !define APP_DIR "${ROOT}\dist\WhitelistBypass-Creator-0.5.4-patched"
!endif
!ifndef OUT_FILE
  !define OUT_FILE "${ROOT}\dist\WhitelistBypass.Creator-0.5.4-patched-x64.exe"
!endif

Name "${APPNAME}"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\WhitelistBypass Creator"
InstallDirRegKey HKCU "${APPKEY}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
CRCCheck on
ManifestDPIAware true
BrandingText "${APPNAME} ${VERSION}"

VIProductVersion "0.5.4.0"
VIAddVersionKey /LANG=1033 "ProductName" "${APPNAME}"
VIAddVersionKey /LANG=1033 "FileDescription" "${APPNAME} Setup"
VIAddVersionKey /LANG=1033 "FileVersion" "${VERSION}.0"
VIAddVersionKey /LANG=1033 "ProductVersion" "${VERSION}.0"
VIAddVersionKey /LANG=1033 "CompanyName" "${COMPANY}"
VIAddVersionKey /LANG=1033 "LegalCopyright" "${COMPANY}"

!define MUI_ICON "${__FILEDIR__}\app.ico"
!define MUI_UNICON "${__FILEDIR__}\app.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APPEXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Launch ${APPNAME}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "Install"
  SetShellVarContext current
  SetRegView 64
  SetOutPath "$INSTDIR"

  ; A running copy keeps the exe locked; close it before replacing files.
  nsExec::Exec 'taskkill /IM "${APPEXE}" /F'

  File /r "${APP_DIR}\*"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\${APPEXE}"
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${APPEXE}"

  WriteRegStr HKCU "${APPKEY}" "InstallDir" "$INSTDIR"

  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "${COMPANY}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${APPEXE}"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1

  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" $0
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  SetRegView 64
  ; The app may be running from the install dir during uninstall.
  nsExec::Exec 'taskkill /IM "${APPEXE}" /F'

  Delete "$DESKTOP\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk"
  RMDir "$SMPROGRAMS\${APPNAME}"

  ; Sessions and cookies live in %APPDATA%; they are intentionally kept.
  RMDir /r "$INSTDIR"

  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKCU "${APPKEY}"
SectionEnd
