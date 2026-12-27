Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "x64.nsh"
Name "NeuroDrive 2.0"
OutFile "${OUT}\Instalar-NeuroDrive-2.0-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\NeuroDrive"

VIProductVersion 2.0.0.0
VIAddVersionKey "ProductName" "NeuroDrive"
VIAddVersionKey "FileVersion" "2.0.0"
VIAddVersionKey "FileDescription" "NeuroDrive para Windows"
VIAddVersionKey "LegalCopyright" "NeuroDrive"
SetCompressor /SOLID lzma
!define MUI_ABORTWARNING
!define MUI_ICON "${PAYLOAD}\NeuroDrive.ico"
!define MUI_UNICON "${PAYLOAD}\NeuroDrive.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${ART}\start.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${ART}\start.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "${ART}\header.bmp"
!define MUI_BGCOLOR "09141F"
!define MUI_TEXTCOLOR "F0F7FB"
!define MUI_INSTFILESPAGE_COLORS "97F3CD 102431"
!define MUI_WELCOMEPAGE_TITLE "Prepare-se para a largada"
!define MUI_WELCOMEPAGE_TEXT "NeuroDrive 2.0    /    Windows x64$\r$\n$\r$\nEntre com a conta do site para disputar corridas com amigos, personalizar seu carro e continuar sua carreira.$\r$\n$\r$\nSem conexão? O atalho NeuroDrive Offline usa uma cópia do jogo com progresso separado.$\r$\n$\r$\nRequer o Microsoft Edge WebView2 Runtime."
!define MUI_FINISHPAGE_TITLE "Tudo pronto para correr"
!define MUI_FINISHPAGE_TEXT "Abra o NeuroDrive pela área de trabalho. Para jogar sem internet, procure NeuroDrive Offline no menu Iniciar.$\r$\n$\r$\nWASD ou setas    /    Pilotar$\r$\nEspaço    /    Freio de mão$\r$\nF11    /    Tela cheia$\r$\nEsc    /    Pausa"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir NeuroDrive"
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
  CreateShortcut "$DESKTOP\NeuroDrive.lnk" "$INSTDIR\NeuroDrive.exe" "" "$INSTDIR\NeuroDrive.ico" 0
  CreateShortcut "$SMPROGRAMS\NeuroDrive.lnk" "$INSTDIR\NeuroDrive.exe" "" "$INSTDIR\NeuroDrive.ico" 0
  CreateShortcut "$SMPROGRAMS\NeuroDrive Offline.lnk" "$INSTDIR\NeuroDrive.exe" "--offline" "$INSTDIR\NeuroDrive.ico" 0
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
  Delete "$SMPROGRAMS\NeuroDrive Offline.lnk"
  DeleteRegKey HKCU "${KEY}"
  !endif
  !include "${MANIFEST}"
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir "$INSTDIR"
SectionEnd