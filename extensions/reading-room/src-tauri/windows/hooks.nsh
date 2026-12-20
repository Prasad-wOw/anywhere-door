!macro NSIS_HOOK_POSTINSTALL
  ; Register custom per-format icons for Reading Room file associations in Windows Explorer
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.pdf\DefaultIcon" "" "$INSTDIR\icons\filetypes\pdf.ico,0"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.epub\DefaultIcon" "" "$INSTDIR\icons\filetypes\epub.ico,0"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.docx\DefaultIcon" "" "$INSTDIR\icons\filetypes\docx.ico,0"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.pptx\DefaultIcon" "" "$INSTDIR\icons\filetypes\pptx.ico,0"

  ; Associate OpenWithProgids so Explorer shows Reading Room icons cleanly
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.pdf\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.epub\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.docx\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.pptx\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  WriteRegStr SHCTX "Software\Classes\.pdf\OpenWithProgids" "ReadingRoom.pdf" ""
  WriteRegStr SHCTX "Software\Classes\.epub\OpenWithProgids" "ReadingRoom.epub" ""
  WriteRegStr SHCTX "Software\Classes\.docx\OpenWithProgids" "ReadingRoom.docx" ""
  WriteRegStr SHCTX "Software\Classes\.pptx\OpenWithProgids" "ReadingRoom.pptx" ""

  ; Notify Windows Shell to refresh file-type icon cache
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
