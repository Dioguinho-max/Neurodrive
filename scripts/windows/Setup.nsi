Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "x64.nsh"
Name "NeuroDrive 2.0"
OutFile "${OUT}\Instalar-NeuroDrive-2.0-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\NeuroDrive"
Icon "${PAYLOAD}\NeuroDrive.ico"
UninstallIcon "${PAYLOAD}\NeuroDrive.ico"
VIProductVersion 2.0.0.0
VIAddVersionKey "ProductName" "NeuroDrive"
VIAddVersionKey "FileVersion" "2.0.0"
VIAddVersionKey "FileDescription" "NeuroDrive para Windows"
VIAddVersionKey "LegalCopyright" "NeuroDrive"
SetCompressor /SOLID lzma
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "NeuroDrive 2.0"
!define MUI_WELCOMEPAGE_TEXT "Instale o NeuroDrive para o seu usuário do Windows.$\r$\n$\r$\nJogue neste PC sem internet ou entre com a conta do site no modo conectado.$\r$\n$\r$\nRequer o Microsoft Edge WebView2 Runtime."
!define MUI_FINISHPAGE_RUN "$INSTDIR\NeuroDrive.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\NeuroDrive"
Function .onInit
  ${Unless} ${RunningX64}
    MessageBox MB_OK "Este jogo requer Windows de 64 bits."
    Abort
  ${EndUnless}
FunctionEnd
Section
  SetOutPath "$INSTDIR"
  File /r "${PAYLOAD}\*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  !ifndef TEST
  CreateShortcut "$DESKTOP\NeuroDrive.lnk" "$INSTDIR\NeuroDrive.exe"
  CreateShortcut "$SMPROGRAMS\NeuroDrive.lnk" "$INSTDIR\NeuroDrive.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "NeuroDrive"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "2.0.0"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\NeuroDrive.exe"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  !endif
SectionEnd
Section "Uninstall"
  !ifndef TEST
  Delete "$DESKTOP\NeuroDrive.lnk"
  Delete "$SMPROGRAMS\NeuroDrive.lnk"
  DeleteRegKey HKCU "${KEY}"
  !endif
  !include "${MANIFEST}"
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir "$INSTDIR"
SectionEnd