import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Image as ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Palette,
  Quote,
  Redo2,
  Strikethrough,
  Table,
  Type,
  Underline,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { reportPlatformError } from '../campus/errorTracker';
import { CAMPUS_COVER_OPTIONS } from '../campus/types';

export interface WordRichEditorProps {
  value: string;
  onChange: (nextHtml: string) => void;
  placeholder?: string;
  minHeight?: number;
}

const FONT_FAMILIES: { label: string; value: string }[] = [
  { label: 'Predeterminada (Inter)', value: 'Inter, system-ui, sans-serif' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", sans-serif' },
  { label: 'Courier New (Monoespaciado)', value: '"Courier New", Courier, monospace' },
];

const FONT_SIZES: { label: string; commandSize: string }[] = [
  { label: '10 pt (Muy pequeño)', commandSize: '1' },
  { label: '12 pt (Pequeño)', commandSize: '2' },
  { label: '14 pt (Normal)', commandSize: '3' },
  { label: '16 pt (Mediano)', commandSize: '4' },
  { label: '18 pt (Grande)', commandSize: '5' },
  { label: '24 pt (Título)', commandSize: '6' },
  { label: '32 pt (Portada)', commandSize: '7' },
];

const TEXT_COLORS: { label: string; hex: string }[] = [
  { label: 'Negro', hex: '#0f172a' },
  { label: 'Azul institucional', hex: '#172554' },
  { label: 'Azul cielo', hex: '#0284c7' },
  { label: 'Verde esmeralda', hex: '#047857' },
  { label: 'Ámbar', hex: '#b45309' },
  { label: 'Rojo', hex: '#dc2626' },
  { label: 'Violeta', hex: '#6d28d9' },
  { label: 'Gris', hex: '#475569' },
];

const HIGHLIGHT_COLORS: { label: string; hex: string }[] = [
  { label: 'Sin resaltado', hex: 'transparent' },
  { label: 'Amarillo suave', hex: '#fef08a' },
  { label: 'Celeste suave', hex: '#bae6fd' },
  { label: 'Verde suave', hex: '#bbf7d0' },
  { label: 'Rosa suave', hex: '#fbcfe8' },
  { label: 'Naranja suave', hex: '#fed7aa' },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isRichHtmlContent(raw: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(raw);
}

function normalizeInitialHtml(raw: string): string {
  if (!raw || !raw.trim()) return '';
  if (isRichHtmlContent(raw)) return raw;
  return raw
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br/>')}</p>`)
    .join('');
}

function isAllowedImageSrc(src: string): boolean {
  const trimmed = src.trim();
  return (
    /^https:\/\/[^\s"'<>]+$/i.test(trimmed) ||
    /^\/assets\/[^\s"'<>]+$/i.test(trimmed) ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)
  );
}

function isAllowedLinkHref(href: string): boolean {
  const trimmed = href.trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(trimmed) || /^mailto:[^\s"'<>]+$/i.test(trimmed);
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Formato de imagen no válido.'));
      img.onload = () => {
        const maxWidth = 720;
        const maxHeight = 520;
        let width = img.width;
        let height = img.height;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        resolve(compressed);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function WordRichEditor({
  value,
  onChange,
  placeholder = 'Escribe o pega aquí el contenido del documento con formato tipo Word...',
  minHeight = 260,
}: WordRichEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>(value);
  const savedRangeRef = useRef<Range | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fontFamily, setFontFamily] = useState(FONT_FAMILIES[0].value);
  const [fontSize, setFontSize] = useState('3');
  const [textColor, setTextColor] = useState('#0f172a');
  const [highlightColor, setHighlightColor] = useState('#fef08a');

  const [showImagePanel, setShowImagePanel] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageWidthPct, setImageWidthPct] = useState<'100%' | '75%' | '50%'>('100%');
  const [imageError, setImageError] = useState('');

  const [showLinkPanel, setShowLinkPanel] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkTextInput, setLinkTextInput] = useState('');

  // Sync external value changes into the editable surface without resetting cursor mid-typing
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current) {
      const normalized = normalizeInitialHtml(value);
      el.innerHTML = normalized;
      lastEmittedRef.current = value;
    } else if (el.innerHTML === '' && value) {
      el.innerHTML = normalizeInitialHtml(value);
    }
  }, [value]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    if (savedRangeRef.current) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      }
    }
  };

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const html = el.innerHTML;
    lastEmittedRef.current = html;
    onChange(html);
  };

  const exec = (command: string, arg?: string) => {
    restoreSelection();
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(command, false, arg);
    saveSelection();
    emitChange();
  };

  const insertHtmlAtCursor = (htmlSnippet: string) => {
    restoreSelection();
    document.execCommand('insertHTML', false, htmlSnippet);
    saveSelection();
    emitChange();
  };

  const handleInsertImageSrc = (src: string) => {
    setImageError('');
    if (!isAllowedImageSrc(src)) {
      const msg = 'Ingresa una URL https:// válida o sube una imagen desde tu equipo.';
      setImageError(msg);
      reportPlatformError({
        source: 'Subida de imagen en editor',
        message: msg,
        category: 'upload',
      });
      return;
    }
    const safeSrc = src.trim().replace(/"/g, '&quot;');
    const widthStyle =
      imageWidthPct === '50%' ? '50%' : imageWidthPct === '75%' ? '75%' : '100%';
    insertHtmlAtCursor(
      `<figure style="margin: 12px 0;"><img src="${safeSrc}" alt="Imagen del curso" style="max-width: ${widthStyle}; height: auto; border-radius: 8px; display: block;" /></figure><p><br/></p>`
    );
    setImageUrlInput('');
    setShowImagePanel(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      const msg = `Archivo "${file.name}": formato no válido. Selecciona una imagen (JPG, PNG, WEBP o GIF).`;
      setImageError('Selecciona un archivo de imagen (JPG, PNG, WEBP o GIF).');
      reportPlatformError({
        source: 'Subida de archivo en editor',
        message: msg,
        category: 'upload',
      });
      return;
    }
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      handleInsertImageSrc(dataUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al insertar la imagen.';
      setImageError(msg);
      reportPlatformError({
        source: `Subida de imagen (${file.name})`,
        message: msg,
        category: 'upload',
      });
    }
  };

  const handleInsertLink = () => {
    const rawHref = linkUrlInput.trim();
    const normalizedHref =
      rawHref && !/^https?:\/\//i.test(rawHref) && !/^mailto:/i.test(rawHref)
        ? `https://${rawHref}`
        : rawHref;
    if (!isAllowedLinkHref(normalizedHref)) return;
    const label = escapeHtml(linkTextInput.trim() || normalizedHref);
    const safeHref = normalizedHref.replace(/"/g, '&quot;');
    insertHtmlAtCursor(
      `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="color: #0284c7; text-decoration: underline;">${label}</a> `
    );
    setLinkUrlInput('');
    setLinkTextInput('');
    setShowLinkPanel(false);
  };

  const handleInsertTable = () => {
    insertHtmlAtCursor(
      `<table style="width:100%; border-collapse: collapse; margin: 12px 0; font-size: 14px;">
        <thead>
          <tr style="background-color: #f1f5f9;">
            <th style="border: 1px solid #cbd5e1; padding: 8px; text-align: left;">Columna 1</th>
            <th style="border: 1px solid #cbd5e1; padding: 8px; text-align: left;">Columna 2</th>
            <th style="border: 1px solid #cbd5e1; padding: 8px; text-align: left;">Columna 3</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="border: 1px solid #cbd5e1; padding: 8px;">Dato 1</td>
            <td style="border: 1px solid #cbd5e1; padding: 8px;">Dato 2</td>
            <td style="border: 1px solid #cbd5e1; padding: 8px;">Dato 3</td>
          </tr>
          <tr>
            <td style="border: 1px solid #cbd5e1; padding: 8px;">Dato 4</td>
            <td style="border: 1px solid #cbd5e1; padding: 8px;">Dato 5</td>
            <td style="border: 1px solid #cbd5e1; padding: 8px;">Dato 6</td>
          </tr>
        </tbody>
      </table><p><br/></p>`
    );
  };

  return (
    <div className="border border-slate-300 rounded-lg bg-white overflow-hidden">
      {/* Word-Style Ribbon Toolbar */}
      <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-2 space-y-2 select-none">
        {/* Row 1: Font Family, Font Size, Headings, Undo/Redo, Clear */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 bg-white border border-slate-300 rounded px-1.5 py-0.5">
            <Type className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <select
              aria-label="Tipo de letra"
              value={fontFamily}
              onChange={(e) => {
                setFontFamily(e.target.value);
                exec('fontName', e.target.value);
              }}
              className="text-xs text-blue-950 bg-transparent py-1 pr-1 focus:outline-none cursor-pointer"
            >
              {FONT_FAMILIES.map((f) => (
                <option key={f.label} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center bg-white border border-slate-300 rounded px-1.5 py-0.5">
            <select
              aria-label="Tamaño de letra"
              value={fontSize}
              onChange={(e) => {
                setFontSize(e.target.value);
                exec('fontSize', e.target.value);
              }}
              className="text-xs text-blue-950 bg-transparent py-1 pr-1 focus:outline-none cursor-pointer"
            >
              {FONT_SIZES.map((s) => (
                <option key={s.commandSize} value={s.commandSize}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <span className="h-5 w-px bg-slate-300 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('formatBlock', 'H1')}
            title="Título 1"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Heading1 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('formatBlock', 'H2')}
            title="Título 2"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Heading2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('formatBlock', 'H3')}
            title="Subtítulo"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Heading3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('formatBlock', 'P')}
            title="Párrafo normal"
            className="px-2 py-1 rounded hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Párrafo
          </button>

          <span className="h-5 w-px bg-slate-300 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('undo')}
            title="Deshacer"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('redo')}
            title="Rehacer"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('removeFormat')}
            title="Limpiar formato"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Eraser className="w-4 h-4" />
          </button>
        </div>

        {/* Row 2: Bold, Italic, Underline, Strike, Colors, Alignment, Lists, Indent, Media/Table */}
        <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-200">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('bold')}
            title="Negrita (Ctrl+B)"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-800 cursor-pointer"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('italic')}
            title="Cursiva (Ctrl+I)"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-800 cursor-pointer"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('underline')}
            title="Subrayado (Ctrl+U)"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-800 cursor-pointer"
          >
            <Underline className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('strikeThrough')}
            title="Tachado"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-800 cursor-pointer"
          >
            <Strikethrough className="w-4 h-4" />
          </button>

          <span className="h-5 w-px bg-slate-300 mx-0.5" aria-hidden="true" />

          {/* Text Color Picker + Quick Swatches */}
          <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-300">
            <Palette className="w-3.5 h-3.5 text-slate-600" />
            <input
              type="color"
              aria-label="Color de texto"
              title="Color de letra personalizado"
              value={textColor}
              onChange={(e) => {
                setTextColor(e.target.value);
                exec('foreColor', e.target.value);
              }}
              className="w-5 h-5 border-0 p-0 bg-transparent cursor-pointer"
            />
            <div className="hidden sm:flex items-center gap-1 pl-1">
              {TEXT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setTextColor(c.hex);
                    exec('foreColor', c.hex);
                  }}
                  title={`Color: ${c.label}`}
                  style={{ backgroundColor: c.hex }}
                  className="w-3.5 h-3.5 rounded-sm border border-slate-300 cursor-pointer"
                />
              ))}
            </div>
          </div>

          {/* Highlight Color Picker */}
          <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-300">
            <Highlighter className="w-3.5 h-3.5 text-amber-600" />
            <input
              type="color"
              aria-label="Color de resaltado"
              title="Resaltador de texto"
              value={highlightColor}
              onChange={(e) => {
                setHighlightColor(e.target.value);
                exec('hiliteColor', e.target.value);
              }}
              className="w-5 h-5 border-0 p-0 bg-transparent cursor-pointer"
            />
            <div className="hidden md:flex items-center gap-1 pl-1">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => exec('hiliteColor', c.hex)}
                  title={c.label}
                  style={{
                    backgroundColor: c.hex === 'transparent' ? '#ffffff' : c.hex,
                  }}
                  className="w-3.5 h-3.5 rounded-sm border border-slate-300 cursor-pointer"
                />
              ))}
            </div>
          </div>

          <span className="h-5 w-px bg-slate-300 mx-0.5" aria-hidden="true" />

          {/* Alignment */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('justifyLeft')}
            title="Alinear a la izquierda"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <AlignLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('justifyCenter')}
            title="Centrar"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <AlignCenter className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('justifyRight')}
            title="Alinear a la derecha"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <AlignRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('justifyFull')}
            title="Justificar"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <AlignJustify className="w-4 h-4" />
          </button>

          <span className="h-5 w-px bg-slate-300 mx-0.5" aria-hidden="true" />

          {/* Lists & Indentation */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('insertUnorderedList')}
            title="Lista con viñetas"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('insertOrderedList')}
            title="Lista numerada"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <ListOrdered className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('outdent')}
            title="Disminuir sangría"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <IndentDecrease className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('indent')}
            title="Aumentar sangría"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <IndentIncrease className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('formatBlock', 'BLOCKQUOTE')}
            title="Cita destacada"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Quote className="w-4 h-4" />
          </button>

          <span className="h-5 w-px bg-slate-300 mx-0.5" aria-hidden="true" />

          {/* Insert Image, Link, Table, Divider */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              saveSelection();
              setShowImagePanel((v) => !v);
              setShowLinkPanel(false);
            }}
            title="Insertar imagen"
            className={`px-2 py-1 rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
              showImagePanel
                ? 'bg-blue-950 text-white'
                : 'bg-white border border-slate-300 text-blue-950 hover:bg-sky-50'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 text-sky-600" />
            <span>Imagen</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              saveSelection();
              setShowLinkPanel((v) => !v);
              setShowImagePanel(false);
            }}
            title="Insertar enlace"
            className={`px-2 py-1 rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
              showLinkPanel
                ? 'bg-blue-950 text-white'
                : 'bg-white border border-slate-300 text-blue-950 hover:bg-sky-50'
            }`}
          >
            <Link2 className="w-3.5 h-3.5 text-sky-600" />
            <span>Enlace</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleInsertTable}
            title="Insertar tabla 3x3"
            className="px-2 py-1 rounded bg-white border border-slate-300 hover:bg-sky-50 text-xs font-semibold text-blue-950 inline-flex items-center gap-1 cursor-pointer"
          >
            <Table className="w-3.5 h-3.5 text-sky-600" />
            <span>Tabla</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('insertHorizontalRule')}
            title="Insertar línea divisoria"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>

        {/* Expandable Image Inserter Popover Bar */}
        {showImagePanel && (
          <div className="p-3 bg-white border border-sky-200 rounded-lg space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-blue-950">
                Insertar imagen en el documento
              </span>
              <button
                type="button"
                onClick={() => setShowImagePanel(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {imageError && <p className="text-xs text-red-600 font-medium">{imageError}</p>}

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <span>Tamaño:</span>
                {(['100%', '75%', '50%'] as const).map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setImageWidthPct(pct)}
                    className={`px-2 py-0.5 rounded border text-xs font-semibold cursor-pointer ${
                      imageWidthPct === pct
                        ? 'bg-blue-950 text-white border-blue-950'
                        : 'bg-slate-50 text-slate-700 border-slate-300'
                    }`}
                  >
                    {pct}
                  </button>
                ))}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[32px] px-3 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Subir desde mi ordenador</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="url"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="O pega la URL de una imagen (https://...)"
                className="flex-1 min-w-[220px] min-h-[32px] px-2.5 rounded border border-slate-300 text-xs text-blue-950"
              />
              <button
                type="button"
                onClick={() => handleInsertImageSrc(imageUrlInput)}
                className="min-h-[32px] px-3 py-1 rounded bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold cursor-pointer"
              >
                Insertar URL
              </button>
            </div>

            <div className="pt-1 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500">Imágenes del campus:</span>
              {CAMPUS_COVER_OPTIONS.map((opt) => (
                <button
                  key={opt.path}
                  type="button"
                  onClick={() => handleInsertImageSrc(opt.path)}
                  className="px-2 py-0.5 rounded bg-slate-100 hover:bg-sky-50 text-[11px] font-medium text-blue-950 border border-slate-200 cursor-pointer"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Expandable Link Inserter Bar */}
        {showLinkPanel && (
          <div className="p-3 bg-white border border-sky-200 rounded-lg space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-blue-950">Insertar hipervínculo</span>
              <button
                type="button"
                onClick={() => setShowLinkPanel(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={linkTextInput}
                onChange={(e) => setLinkTextInput(e.target.value)}
                placeholder="Texto visible del enlace (opcional)"
                className="min-h-[32px] px-2.5 rounded border border-slate-300 text-xs text-blue-950"
              />
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={linkUrlInput}
                  onChange={(e) => setLinkUrlInput(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 min-h-[32px] px-2.5 rounded border border-slate-300 text-xs text-blue-950"
                />
                <button
                  type="button"
                  onClick={handleInsertLink}
                  className="min-h-[32px] px-3 py-1 rounded bg-blue-950 text-white text-xs font-semibold cursor-pointer"
                >
                  Insertar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Word-Like Document Canvas */}
      <div className="bg-slate-50/70 p-2 sm:p-4">
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitChange}
          onBlur={() => {
            saveSelection();
            emitChange();
          }}
          onKeyUp={saveSelection}
          onMouseUp={saveSelection}
          data-placeholder={placeholder}
          style={{ minHeight: `${minHeight}px` }}
          className="bg-white border border-slate-200 shadow-xs rounded px-4 sm:px-6 py-4 text-sm text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-500/40 [&_h1]:text-2xl [&_h1]:font-extrabold [&_h1]:text-blue-950 [&_h1]:my-2 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-blue-950 [&_h2]:my-2 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-blue-950 [&_h3]:my-1.5 [&_p]:my-1.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-2 [&_blockquote]:border-l-4 [&_blockquote]:border-sky-500 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-slate-600 [&_blockquote]:my-2 [&_a]:text-sky-600 [&_a]:underline [&_img]:max-w-full [&_img]:rounded-lg [&_img]:my-2"
        />
      </div>
    </div>
  );
}

/**
 * Safe DOM-based rich content renderer for displaying Word-formatted HTML
 * without raw innerHTML injection vulnerabilities.
 */
const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'del',
  'span',
  'font',
  'h1',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'blockquote',
  'hr',
  'a',
  'img',
  'figure',
  'figcaption',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'div',
]);

const FONT_SIZE_MAP: Record<string, string> = {
  '1': '11px',
  '2': '13px',
  '3': '15px',
  '4': '17px',
  '5': '20px',
  '6': '26px',
  '7': '34px',
};

function parseSafeInlineStyle(styleAttr: string, alignAttr?: string | null): React.CSSProperties {
  const result: React.CSSProperties = {};
  if (alignAttr && /^(left|center|right|justify)$/i.test(alignAttr.trim())) {
    result.textAlign = alignAttr.trim().toLowerCase() as React.CSSProperties['textAlign'];
  }
  if (!styleAttr) return result;

  const declarations = styleAttr.split(';');
  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!val || /url\s*\(|expression|javascript/i.test(val)) continue;

    switch (prop) {
      case 'color':
        result.color = val;
        break;
      case 'background-color':
      case 'background':
        result.backgroundColor = val;
        break;
      case 'font-family':
        result.fontFamily = val;
        break;
      case 'font-size':
        result.fontSize = val;
        break;
      case 'font-weight':
        result.fontWeight = val as React.CSSProperties['fontWeight'];
        break;
      case 'font-style':
        result.fontStyle = val as React.CSSProperties['fontStyle'];
        break;
      case 'text-decoration':
      case 'text-decoration-line':
        result.textDecoration = val;
        break;
      case 'text-align':
        if (/^(left|center|right|justify)$/i.test(val)) {
          result.textAlign = val.toLowerCase() as React.CSSProperties['textAlign'];
        }
        break;
      case 'max-width':
        result.maxWidth = val;
        break;
      case 'width':
        result.width = val;
        break;
      case 'height':
        result.height = val;
        break;
      case 'padding':
        result.padding = val;
        break;
      case 'margin':
        result.margin = val;
        break;
      case 'border':
        result.border = val;
        break;
      case 'border-collapse':
        result.borderCollapse = val as React.CSSProperties['borderCollapse'];
        break;
      case 'border-radius':
        result.borderRadius = val;
        break;
      case 'display':
        result.display = val;
        break;
      default:
        break;
    }
  }
  return result;
}

function renderDomNode(node: ChildNode, keyPrefix: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((child, idx) =>
    renderDomNode(child, `${keyPrefix}-${idx}`)
  );

  if (!ALLOWED_TAGS.has(tag)) {
    return <React.Fragment key={keyPrefix}>{children}</React.Fragment>;
  }

  const style = parseSafeInlineStyle(el.getAttribute('style') || '', el.getAttribute('align'));

  if (tag === 'br') {
    return <br key={keyPrefix} />;
  }
  if (tag === 'hr') {
    return <hr key={keyPrefix} className="my-3 border-slate-200" />;
  }
  if (tag === 'img') {
    const src = el.getAttribute('src') || '';
    if (!isAllowedImageSrc(src)) return null;
    const alt = el.getAttribute('alt') || 'Imagen del curso';
    return (
      <img
        key={keyPrefix}
        src={src}
        alt={alt}
        style={style}
        className="max-w-full h-auto rounded-lg my-2"
      />
    );
  }
  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    if (!isAllowedLinkHref(href)) {
      return (
        <span key={keyPrefix} style={style}>
          {children}
        </span>
      );
    }
    return (
      <a
        key={keyPrefix}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        style={style}
        className="text-sky-600 underline hover:text-sky-800"
      >
        {children}
      </a>
    );
  }
  if (tag === 'font') {
    const color = el.getAttribute('color');
    const face = el.getAttribute('face');
    const size = el.getAttribute('size');
    const fontStyle: React.CSSProperties = { ...style };
    if (color) fontStyle.color = color;
    if (face) fontStyle.fontFamily = face;
    if (size && FONT_SIZE_MAP[size]) fontStyle.fontSize = FONT_SIZE_MAP[size];
    return (
      <span key={keyPrefix} style={fontStyle}>
        {children}
      </span>
    );
  }

  return React.createElement(tag, { key: keyPrefix, style }, children);
}

export function WordRichContentView({ content }: { content: string }) {
  if (!content || !content.trim()) return null;

  if (!isRichHtmlContent(content)) {
    return (
      <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{content}</div>
    );
  }

  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return <div className="text-sm text-slate-700 leading-relaxed">{content}</div>;
  }

  const parser = new DOMParser();
  const parsed = parser.parseFromString(content, 'text/html');
  const nodes = Array.from(parsed.body.childNodes).map((node, idx) =>
    renderDomNode(node, `rich-${idx}`)
  );

  return (
    <div className="text-sm text-slate-800 leading-relaxed [&_h1]:text-2xl [&_h1]:font-extrabold [&_h1]:text-blue-950 [&_h1]:my-2 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-blue-950 [&_h2]:my-2 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-blue-950 [&_h3]:my-1.5 [&_p]:my-1.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-2 [&_blockquote]:border-l-4 [&_blockquote]:border-sky-500 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-slate-600 [&_blockquote]:my-2 [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:p-2 [&_td]:border [&_td]:border-slate-300 [&_td]:p-2">
      {nodes}
    </div>
  );
}
