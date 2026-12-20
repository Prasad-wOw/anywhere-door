!macro NSIS_HOOK_POSTINSTALL
  ; Copy our custom filetype icons explicitly where Windows Explorer expects them
  CreateDirectory "$INSTDIR\icons\filetypes"

  ; 1. Dedicated Reading Room ProgIds (per-extension icons)
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.pdf" "" "PDF Document"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.pdf\DefaultIcon" "" "$INSTDIR\icons\filetypes\pdf.ico,0"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.pdf\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  WriteRegStr SHCTX "Software\Classes\ReadingRoom.epub" "" "EPUB Book"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.epub\DefaultIcon" "" "$INSTDIR\icons\filetypes\epub.ico,0"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.epub\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  WriteRegStr SHCTX "Software\Classes\ReadingRoom.docx" "" "Word Document"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.docx\DefaultIcon" "" "$INSTDIR\icons\filetypes\docx.ico,0"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.docx\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  WriteRegStr SHCTX "Software\Classes\ReadingRoom.pptx" "" "PowerPoint Presentation"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.pptx\DefaultIcon" "" "$INSTDIR\icons\filetypes\pptx.ico,0"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.pptx\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  ; 2. Override Tauri-generated ProgId DefaultIcons so Explorer NEVER falls back to the main app icon
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.FileAssociation.pdf\DefaultIcon" "" "$INSTDIR\icons\filetypes\pdf.ico,0"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.FileAssociation.epub\DefaultIcon" "" "$INSTDIR\icons\filetypes\epub.ico,0"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.FileAssociation.docx\DefaultIcon" "" "$INSTDIR\icons\filetypes\docx.ico,0"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.FileAssociation.pptx\DefaultIcon" "" "$INSTDIR\icons\filetypes\pptx.ico,0"

  WriteRegStr SHCTX "Software\Classes\com.anywheredoor.readingroom.pdf\DefaultIcon" "" "$INSTDIR\icons\filetypes\pdf.ico,0"
  WriteRegStr SHCTX "Software\Classes\com.anywheredoor.readingroom.epub\DefaultIcon" "" "$INSTDIR\icons\filetypes\epub.ico,0"
  WriteRegStr SHCTX "Software\Classes\com.anywheredoor.readingroom.docx\DefaultIcon" "" "$INSTDIR\icons\filetypes\docx.ico,0"
  WriteRegStr SHCTX "Software\Classes\com.anywheredoor.readingroom.pptx\DefaultIcon" "" "$INSTDIR\icons\filetypes\pptx.ico,0"

  ; 3. Only register under OpenWithProgids so we never clobber another app's DefaultIcon
  WriteRegStr SHCTX "Software\Classes\.pdf\OpenWithProgids" "ReadingRoom.pdf" ""
  WriteRegStr SHCTX "Software\Classes\.epub\OpenWithProgids" "ReadingRoom.epub" ""
  WriteRegStr SHCTX "Software\Classes\.docx\OpenWithProgids" "ReadingRoom.docx" ""
  WriteRegStr SHCTX "Software\Classes\.pptx\OpenWithProgids" "ReadingRoom.pptx" ""

  ; 4. Flush Windows Explorer icon cache immediately
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
