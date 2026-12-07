<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { EditorContent, useEditor } from '@tiptap/vue-3';
import { Placeholder } from '@tiptap/extension-placeholder';
import StarterKit from '@tiptap/starter-kit';
import { TableKit, TableRow } from '@tiptap/extension-table';
import { Color } from '@tiptap/extension-text-style/color';
import { FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import {
  deleteTopicAsset,
  getTopicAssetUrl,
  uploadTopicImage,
} from '@/data/topic-assets.js';
import { getErrorMessage } from '@/lib/supabase.js';
import {
  TopicCallout,
  TopicHorizontalRule,
  TopicImage,
  TopicImageRow,
} from '@/lib/topic-editor-extensions.js';

const TopicTableRow = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      height: {
        default: null,
        parseHTML: (element) => {
          const height = Number.parseInt(
            element.getAttribute('data-row-height') ?? element.style.height,
            10,
          );
          return Number.isFinite(height) && height > 0 ? height : null;
        },
        renderHTML: ({ height }) => height
          ? { 'data-row-height': height, style: `height: ${height}px` }
          : {},
      },
    };
  },
});

const props = defineProps({
  topicId: {
    type: [String, Number],
    required: true,
  },
  subjectColor: {
    type: String,
    required: true,
  },
  modelValue: {
    type: [Object, String],
    default: null,
  },
  saveStatus: {
    type: String,
    default: 'saved',
  },
});

const emit = defineEmits(['update:modelValue']);
const imageInput = ref(null);
const imageRowInput = ref(null);
const textColorInput = ref(null);
const isUploadingImage = ref(false);
const showFormattingTools = ref(false);
const editorError = ref('');
let contentRestored = false;
const saveStatusLabel = computed(() => {
  if (props.saveStatus === 'saving') return 'Salvando...';
  if (props.saveStatus === 'error') return 'Não foi possível salvar';
  return 'Salvo';
});

const editor = useEditor({
  extensions: [
    StarterKit.configure({
      horizontalRule: false,
      link: { openOnClick: false },
      heading: { levels: [1, 2, 3] },
    }),
    TextStyle,
    Color,
    FontFamily,
    FontSize,
    TopicHorizontalRule,
    TopicImageRow,
    TopicImage.configure({
      allowBase64: false,
    }),
    TopicCallout,
    Placeholder.configure({ placeholder: 'Escreva seu resumo, organize ideias e registre descobertas...' }),
    TableKit.configure({ table: { resizable: true }, tableRow: false }),
    TopicTableRow,
  ],
  content: { type: 'doc', content: [{ type: 'paragraph' }] },
  onUpdate: ({ editor: currentEditor }) => {
    emit('update:modelValue', toStoredDocument(currentEditor.getJSON()));
  },
});

watch(
  editor,
  (instance) => {
    if (instance && !contentRestored) {
      contentRestored = true;
      void restoreContent(instance);
    }
  },
  { immediate: true },
);

onMounted(() => {
  if (editor.value && !contentRestored) {
    contentRestored = true;
    void restoreContent(editor.value);
  }
});

function toDocument(content) {
  if (content && typeof content === 'object' && content.type === 'doc') {
    return JSON.parse(JSON.stringify(content));
  }

  if (typeof content === 'string' && content.trim()) {
    const paragraphs = content
      .split(/\r?\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
      .map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }));
    return { type: 'doc', content: paragraphs.length ? paragraphs : [{ type: 'paragraph' }] };
  }

  return { type: 'doc', content: [{ type: 'paragraph' }] };
}

function toStoredDocument(document) {
  const storedDocument = JSON.parse(JSON.stringify(document));
  const removeTemporaryUrls = (node) => {
    if (node.type === 'image' && node.attrs?.storagePath) node.attrs.src = null;
    node.content?.forEach(removeTemporaryUrls);
  };
  removeTemporaryUrls(storedDocument);
  return storedDocument;
}

async function restoreImageUrls(node) {
  if (node.type === 'image' && node.attrs?.storagePath) {
    try {
      node.attrs.src = await getTopicAssetUrl(node.attrs.storagePath);
    } catch (error) {
      editorError.value = getErrorMessage(error);
      node.attrs.src = '';
    }
  }

  if (node.content) {
    await Promise.all(node.content.map(restoreImageUrls));
  }
}

async function restoreContent(instance) {
  const document = toDocument(props.modelValue);
  await restoreImageUrls(document);
  if (!instance.isDestroyed) {
    instance.commands.setContent(document, { emitUpdate: false });
  }
}

function toggleHeading(level) {
  editor.value?.chain().focus().toggleHeading({ level }).run();
}

function setBlockStyle(event) {
  const style = event.target.value;
  if (style === 'paragraph') {
    editor.value?.chain().focus().setParagraph().run();
  } else {
    toggleHeading(Number(style));
  }
}

function setFontFamily(event) {
  const fontFamily = event.target.value;
  const chain = editor.value?.chain().focus();
  if (!chain) return;

  if (fontFamily) chain.setFontFamily(fontFamily).run();
  else chain.unsetFontFamily().run();
}

function setFontSize(event) {
  const fontSize = event.target.value;
  const chain = editor.value?.chain().focus();
  if (!chain) return;

  if (fontSize) chain.setFontSize(fontSize).run();
  else chain.unsetFontSize().run();
}

function setTextColor(event) {
  editor.value?.chain().focus().setColor(event.target.value).run();
}

function openTextColorPicker() {
  textColorInput.value?.click();
}

function setLink() {
  const currentUrl = editor.value?.getAttributes('link').href ?? '';
  const url = window.prompt('Endereço do link', currentUrl);
  if (url === null) return;

  const chain = editor.value?.chain().focus();
  if (!chain) return;
  if (url.trim()) chain.setLink({ href: url.trim() }).run();
  else chain.unsetLink().run();
}

function setCallout(kind) {
  const currentEditor = editor.value;
  if (!currentEditor) return;

  const chain = currentEditor.chain().focus();
  if (currentEditor.isActive('topicCallout')) {
    chain.updateAttributes('topicCallout', { kind }).run();
  } else {
    chain.wrapIn('topicCallout', { kind }).run();
  }
}

function insertTable() {
  editor.value?.chain().focus().insertTable({ rows: 2, cols: 2, withHeaderRow: true }).run();
}

function adjustTableRowHeight(amount) {
  const currentEditor = editor.value;
  if (!currentEditor) return;

  const currentHeight = Number(currentEditor.getAttributes('tableRow').height);
  const baseHeight = Number.isFinite(currentHeight) && currentHeight > 0
    ? currentHeight
    : 48;
  const height = Math.min(360, Math.max(36, baseHeight + amount));
  currentEditor.chain().focus().updateAttributes('tableRow', { height }).run();
}

function resetTableRowHeight() {
  editor.value?.chain().focus().updateAttributes('tableRow', { height: null }).run();
}

function insertDivider(variant) {
  editor.value?.chain().focus().insertContent({
    type: 'horizontalRule',
    attrs: { variant },
  }).run();
}

function selectImage() {
  imageInput.value?.click();
}

function selectImageRow() {
  imageRowInput.value?.click();
}

function setImageWidth(event) {
  const displayWidth = event.target.value || null;
  editor.value?.chain().focus().updateAttributes('image', { displayWidth }).run();
}

async function handleImageUpload(event) {
  const [file] = event.target.files ?? [];
  event.target.value = '';
  if (!file || !editor.value) return;

  editorError.value = '';
  isUploadingImage.value = true;
  try {
    const image = await uploadTopicImage(props.topicId, file);
    editor.value.chain().focus().setImage({
      src: image.signedUrl,
      alt: file.name,
      storagePath: image.path,
    }).run();
  } catch (error) {
    editorError.value = getErrorMessage(error);
  } finally {
    isUploadingImage.value = false;
  }
}

async function handleImageRowUpload(event) {
  const files = Array.from(event.target.files ?? []);
  event.target.value = '';
  if (!editor.value || !files.length) return;

  if (files.length !== 2) {
    editorError.value = 'Selecione exatamente duas imagens para colocá-las lado a lado.';
    return;
  }

  editorError.value = '';
  isUploadingImage.value = true;
  const uploadedImages = [];
  try {
    for (const file of files) {
      uploadedImages.push(await uploadTopicImage(props.topicId, file));
    }

    const inserted = editor.value.chain().focus().insertContent({
      type: 'topicImageRow',
      content: uploadedImages.map((image, index) => ({
        type: 'image',
        attrs: {
          src: image.signedUrl,
          alt: files[index].name,
          storagePath: image.path,
          displayWidth: '100%',
        },
      })),
    }).run();
    if (!inserted) {
      throw new Error('Não foi possível inserir as imagens no resumo.');
    }
  } catch (error) {
    const cleanupErrors = [];
    for (const image of uploadedImages) {
      try {
        await deleteTopicAsset(image.path);
      } catch (cleanupError) {
        cleanupErrors.push(getErrorMessage(cleanupError));
      }
    }

    const uploadError = getErrorMessage(error);
    editorError.value = cleanupErrors.length
      ? `${uploadError} Também não foi possível limpar os arquivos enviados: ${cleanupErrors.join('; ')}`
      : uploadError;
  } finally {
    isUploadingImage.value = false;
  }
}
</script>

<template>
  <section class="summary-editor" aria-label="Editor de resumo">
    <div v-if="editor" class="summary-editor-controls">
      <span class="content-save-status" :class="props.saveStatus">
        <span class="save-status-indicator" aria-hidden="true"></span>
        {{ saveStatusLabel }}
      </span>
      <button
        class="formatting-toggle"
        type="button"
        aria-controls="summary-formatting-toolbar"
        :aria-expanded="showFormattingTools"
        @click="showFormattingTools = !showFormattingTools"
      >
        <span class="formatting-toggle-mark" aria-hidden="true">Aa</span>
        <span>Formatar</span>
        <svg
          class="formatting-chevron"
          :class="{ expanded: showFormattingTools }"
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
    </div>
    <div
      v-if="editor?.isActive('table')"
      class="table-toolbar"
      role="toolbar"
      aria-label="Controles da tabela"
    >
      <button
        class="tool-button"
        type="button"
        title="Inserir uma linha acima da selecionada"
        @mousedown.prevent
        @click="editor.chain().focus().addRowBefore().run()"
      >Inserir linha acima</button>
      <button
        class="tool-button"
        type="button"
        title="Inserir uma linha abaixo da selecionada"
        @mousedown.prevent
        @click="editor.chain().focus().addRowAfter().run()"
      >Inserir linha abaixo</button>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <button
        class="tool-button"
        type="button"
        title="Inserir uma coluna à esquerda da selecionada"
        @mousedown.prevent
        @click="editor.chain().focus().addColumnBefore().run()"
      >Inserir coluna à esquerda</button>
      <button
        class="tool-button"
        type="button"
        title="Inserir uma coluna à direita da selecionada"
        @mousedown.prevent
        @click="editor.chain().focus().addColumnAfter().run()"
      >Inserir coluna à direita</button>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <button
        class="tool-button"
        type="button"
        title="Diminuir a altura da linha selecionada"
        @mousedown.prevent
        @click="adjustTableRowHeight(-20)"
      >− Altura</button>
      <button
        class="tool-button"
        type="button"
        title="Aumentar a altura da linha selecionada"
        @mousedown.prevent
        @click="adjustTableRowHeight(20)"
      >+ Altura</button>
      <button
        class="tool-button"
        type="button"
        title="Restaurar a altura automática da linha selecionada"
        @mousedown.prevent
        @click="resetTableRowHeight"
      >Altura padrão</button>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <button
        class="tool-button table-delete-button"
        type="button"
        title="Excluir a linha selecionada"
        @mousedown.prevent
        @click="editor.chain().focus().deleteRow().run()"
      >Excluir linha</button>
      <button
        class="tool-button table-delete-button"
        type="button"
        title="Excluir a coluna selecionada"
        @mousedown.prevent
        @click="editor.chain().focus().deleteColumn().run()"
      >Excluir coluna</button>
      <button
        class="tool-button table-delete-button"
        type="button"
        title="Excluir a tabela inteira"
        @mousedown.prevent
        @click="editor.chain().focus().deleteTable().run()"
      >Excluir tabela</button>
    </div>
    <Transition name="toolbar-reveal">
      <div
        v-if="editor"
        v-show="showFormattingTools"
        id="summary-formatting-toolbar"
        class="editor-toolbar"
        role="toolbar"
        aria-label="Formatação do resumo"
      >
        <label class="block-style-label">
          <span class="sr-only">Estilo do parágrafo</span>
          <select aria-label="Estilo do parágrafo" @change="setBlockStyle">
            <option value="paragraph">Texto</option>
            <option value="1">Título</option>
            <option value="2">Subtítulo</option>
            <option value="3">Título pequeno</option>
          </select>
        </label>
        <label class="block-style-label">
          <span class="sr-only">Fonte do texto</span>
          <select aria-label="Fonte do texto" @change="setFontFamily">
            <option value="">Fonte padrão</option>
            <option value="DM Sans">DM Sans</option>
            <option value="Roboto">Roboto</option>
            <option value="Playfair Display">Playfair Display</option>
          </select>
        </label>
        <label class="block-style-label">
          <span class="sr-only">Tamanho do texto</span>
          <select aria-label="Tamanho do texto" @change="setFontSize">
            <option value="">Tamanho padrão</option>
            <option value="12px">12 px</option>
            <option value="14px">14 px</option>
            <option value="16px">16 px</option>
            <option value="18px">18 px</option>
            <option value="24px">24 px</option>
            <option value="32px">32 px</option>
          </select>
        </label>
        <button
          class="tool-button text-color-button"
          :class="{ active: Boolean(editor.getAttributes('textStyle').color) }"
          type="button"
          title="Escolher a cor do texto selecionado"
          aria-label="Adicionar cor"
          :aria-pressed="Boolean(editor.getAttributes('textStyle').color)"
          @mousedown.prevent
          @click="openTextColorPicker"
        >
          <span
            class="text-color-swatch"
            :style="{ backgroundColor: editor.getAttributes('textStyle').color || props.subjectColor }"
            aria-hidden="true"
          ></span>
          Adicionar cor
        </button>
        <input
          ref="textColorInput"
          class="sr-only"
          type="color"
          aria-label="Escolher cor do texto"
          :value="editor.getAttributes('textStyle').color || props.subjectColor"
          @input="setTextColor"
        />
        <label v-if="editor.isActive('image')" class="block-style-label">
          <span class="sr-only">Largura da imagem selecionada</span>
          <select
            aria-label="Largura da imagem selecionada"
            :value="editor.getAttributes('image').displayWidth || ''"
            @change="setImageWidth"
          >
            <option value="">Tamanho original</option>
            <option value="25%">25%</option>
            <option value="33%">33%</option>
            <option value="50%">50%</option>
            <option value="66%">66%</option>
            <option value="75%">75%</option>
            <option value="100%">100%</option>
          </select>
        </label>
        <span class="toolbar-divider" aria-hidden="true"></span>
        <button
          class="tool-button"
          :class="{ active: editor.isActive('bold') }"
          type="button"
          title="Negrito"
          aria-label="Negrito"
          :aria-pressed="editor.isActive('bold')"
          @mousedown.prevent
          @click="editor.chain().focus().toggleBold().run()"
        ><strong>B</strong></button>
        <button
          class="tool-button italic-tool"
          :class="{ active: editor.isActive('italic') }"
          type="button"
          title="Itálico"
          aria-label="Itálico"
          :aria-pressed="editor.isActive('italic')"
          @mousedown.prevent
          @click="editor.chain().focus().toggleItalic().run()"
        >I</button>
        <button
          class="tool-button underline-tool"
          :class="{ active: editor.isActive('underline') }"
          type="button"
          title="Sublinhado"
          aria-label="Sublinhado"
          :aria-pressed="editor.isActive('underline')"
          @mousedown.prevent
          @click="editor.chain().focus().toggleUnderline().run()"
        >U</button>
        <button
          class="tool-button"
          :class="{ active: editor.isActive('strike') }"
          type="button"
          title="Riscado"
          aria-label="Riscado"
          :aria-pressed="editor.isActive('strike')"
          @mousedown.prevent
          @click="editor.chain().focus().toggleStrike().run()"
        >S</button>
        <span class="toolbar-divider" aria-hidden="true"></span>
        <button
          class="tool-button"
          :class="{ active: editor.isActive('bulletList') }"
          type="button"
          title="Lista com marcadores"
          aria-label="Lista com marcadores"
          :aria-pressed="editor.isActive('bulletList')"
          @mousedown.prevent
          @click="editor.chain().focus().toggleBulletList().run()"
        >• Lista</button>
        <button
          class="tool-button"
          :class="{ active: editor.isActive('orderedList') }"
          type="button"
          title="Lista numerada"
          aria-label="Lista numerada"
          :aria-pressed="editor.isActive('orderedList')"
          @mousedown.prevent
          @click="editor.chain().focus().toggleOrderedList().run()"
        >1. Lista</button>
        <button
          class="tool-button"
          :class="{ active: editor.isActive('blockquote') }"
          type="button"
          title="Citação em bloco"
          aria-label="Citação em bloco"
          :aria-pressed="editor.isActive('blockquote')"
          @mousedown.prevent
          @click="editor.chain().focus().toggleBlockquote().run()"
        >Citação</button>
        <button
          class="tool-button"
          type="button"
          title="Adicionar ou editar link"
          aria-label="Adicionar ou editar link"
          @mousedown.prevent
          @click="setLink"
        >Link</button>
        <span class="toolbar-divider" aria-hidden="true"></span>
        <button
          class="tool-button"
          type="button"
          title="Adicionar imagem"
          aria-label="Adicionar imagem"
          :disabled="isUploadingImage"
          @mousedown.prevent
          @click="selectImage"
        >{{ isUploadingImage ? 'Enviando...' : 'Imagem' }}</button>
        <button
          class="tool-button"
          type="button"
          title="Enviar duas imagens lado a lado"
          aria-label="Enviar duas imagens lado a lado"
          :disabled="isUploadingImage"
          @mousedown.prevent
          @click="selectImageRow"
        >{{ isUploadingImage ? 'Enviando...' : 'Duas imagens' }}</button>
        <input
          ref="imageInput"
          class="image-input"
          type="file"
          accept="image/*"
          @change="handleImageUpload"
        />
        <input
          ref="imageRowInput"
          class="image-input"
          type="file"
          accept="image/*"
          multiple
          @change="handleImageRowUpload"
        />
        <button
          class="tool-button"
          type="button"
          title="Inserir tabela com duas colunas"
          aria-label="Inserir tabela com duas colunas"
          @mousedown.prevent
          @click="insertTable"
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="2" y="2.5" width="12" height="11" rx="1.5" stroke="currentColor" stroke-width="1.2"/>
            <path d="M2.5 6h11M6 3v10M10 3v10" stroke="currentColor" stroke-width="1.2"/>
          </svg>
          Tabela
        </button>
        <button
          class="tool-button divider-tool"
          type="button"
          title="Inserir divisor colorido"
          @mousedown.prevent
          @click="insertDivider('accent')"
        ><span class="divider-preview accent" aria-hidden="true"></span>Divisor</button>
        <button
          class="tool-button divider-tool"
          type="button"
          title="Inserir divisor fino cinza"
          @mousedown.prevent
          @click="insertDivider('subtle')"
        ><span class="divider-preview subtle" aria-hidden="true"></span>Divisor fino</button>
        <span class="toolbar-divider" aria-hidden="true"></span>
        <button
          v-for="callout in [
            { kind: 'info', label: 'Importante' },
            { kind: 'tip', label: 'Dica' },
            { kind: 'observation', label: 'Observação' },
            { kind: 'example', label: 'Exemplo' },
            { kind: 'warning', label: 'Alerta' },
          ]"
          :key="callout.kind"
          class="tool-button callout-tool"
          type="button"
          :title="`Criar bloco: ${callout.label}`"
          @mousedown.prevent
          @click="setCallout(callout.kind)"
        >{{ callout.label }}</button>
      </div>
    </Transition>

    <p v-if="editorError" class="editor-error" role="alert">{{ editorError }}</p>
    <EditorContent v-if="editor" :editor="editor" class="editor-content" />
  </section>
</template>

<style scoped>
.summary-editor {
  overflow: visible;
}

.summary-editor-controls {
  display: flex;
  min-height: 40px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 72%, transparent);
}

.content-save-status {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  font-size: 10px;
}

.content-save-status.saving {
  color: var(--subject-color);
}

.content-save-status.error {
  color: #b54747;
}

.save-status-indicator {
  width: 6px;
  height: 6px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: currentColor;
  opacity: .7;
}

.formatting-toggle {
  display: inline-flex;
  min-height: 34px;
  align-items: center;
  gap: 8px;
  padding: 0 11px;
  border: 1px solid var(--border);
  border-radius: 9px;
  color: var(--text-soft);
  background: var(--surface);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  transition: background .15s ease, border-color .15s ease, color .15s ease;
}

.formatting-toggle:hover,
.formatting-toggle[aria-expanded='true'] {
  border-color: color-mix(in srgb, var(--subject-color) 35%, var(--border));
  color: var(--subject-color);
  background: color-mix(in srgb, var(--subject-color) 5%, var(--surface));
}

.formatting-toggle-mark {
  font-family: var(--font-title);
  font-size: 14px;
  font-weight: 700;
}

.formatting-chevron {
  transition: transform .15s ease;
}

.formatting-chevron.expanded {
  transform: rotate(180deg);
}

.toolbar-reveal-enter-active,
.toolbar-reveal-leave-active {
  overflow: hidden;
  transition: opacity .16s ease, transform .16s ease;
}

.toolbar-reveal-enter-from,
.toolbar-reveal-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

.editor-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  overflow-x: hidden;
  margin-top: 10px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: color-mix(in srgb, var(--surface-soft) 46%, var(--surface));
}

.table-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-top: 10px;
  padding: 8px;
  border: 1px solid color-mix(in srgb, var(--subject-color) 20%, var(--border));
  border-radius: 10px;
  background: color-mix(in srgb, var(--subject-color) 5%, var(--surface));
}

.block-style-label {
  flex: 0 0 auto;
}

.text-color-button {
  border-color: var(--border);
  background: var(--surface);
}

.text-color-swatch {
  width: 12px;
  height: 12px;
  border: 1px solid color-mix(in srgb, var(--text) 20%, transparent);
  border-radius: 3px;
}

.block-style-label select {
  height: 30px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 7px;
  color: var(--text-soft);
  background: var(--surface);
  font: inherit;
  font-size: 10px;
}

.toolbar-divider {
  width: 1px;
  height: 21px;
  flex: 0 0 auto;
  margin: 0 3px;
  background: var(--border);
}

.tool-button {
  display: inline-flex;
  min-width: 29px;
  height: 30px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 7px;
  color: var(--text-soft);
  background: transparent;
  font: inherit;
  font-size: 10px;
  cursor: pointer;
  transition: background .15s ease, color .15s ease, border-color .15s ease;
}

.tool-button:hover,
.tool-button.active {
  border-color: color-mix(in srgb, var(--subject-color) 20%, var(--border));
  color: var(--subject-color);
  background: color-mix(in srgb, var(--subject-color) 9%, var(--surface));
}

.table-delete-button {
  color: #b54747;
}

.table-delete-button:hover {
  border-color: color-mix(in srgb, #b54747 25%, var(--border));
  color: #b54747;
  background: color-mix(in srgb, #b54747 8%, var(--surface));
}

.tool-button:disabled {
  cursor: wait;
  opacity: .6;
}

.italic-tool {
  font-family: var(--font-title);
  font-style: italic;
  font-weight: 700;
}

.underline-tool {
  text-decoration: underline;
  text-underline-offset: 2px;
}

.callout-tool {
  border-color: var(--border);
  background: var(--surface);
}

.divider-tool {
  gap: 6px;
}

.divider-preview {
  width: 19px;
  border-radius: 2px;
}

.divider-preview.accent {
  height: 4px;
  background: var(--subject-color);
}

.divider-preview.subtle {
  height: 1px;
  background: #aeb3ba;
}

.image-input {
  display: none;
}

.editor-error {
  margin: 10px 14px 0;
  color: #b54747;
  font-size: 10px;
  line-height: 1.5;
}

.editor-content {
  container-type: inline-size;
  min-width: 0;
  max-width: 100%;
  min-height: 290px;
  padding: 16px 0 6px;
  color: var(--text);
  overflow-wrap: anywhere;
}

.editor-content :deep(.tiptap) {
  min-width: 0;
  max-width: 100%;
  min-height: 265px;
  outline: none;
  font-size: 12px;
  line-height: 1.8;
  text-align: justify;
  overflow-wrap: anywhere;
}

.editor-content :deep(.tiptap > * + *) {
  margin-top: .75em;
}

.editor-content :deep(.tiptap p.is-editor-empty:first-child::before) {
  float: left;
  height: 0;
  color: var(--muted);
  content: attr(data-placeholder);
  pointer-events: none;
}

.editor-content :deep(.tiptap h1),
.editor-content :deep(.tiptap h2),
.editor-content :deep(.tiptap h3) {
  margin: 1.2em 0 .45em;
  color: var(--text);
  font-family: var(--font-title);
  line-height: 1.3;
  text-align: left;
}

.editor-content :deep(.tiptap h1) {
  font-size: 26px;
}

.editor-content :deep(.tiptap h2) {
  font-size: 21px;
}

.editor-content :deep(.tiptap h3) {
  font-size: 17px;
}

.editor-content :deep(.tiptap ul),
.editor-content :deep(.tiptap ol) {
  padding-left: 1.5em;
}

.editor-content :deep(.tiptap a) {
  color: var(--subject-color);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.editor-content :deep(.tiptap blockquote) {
  margin-inline: 0;
  padding: 10px 14px;
  border-left: 3px solid color-mix(in srgb, var(--subject-color) 60%, var(--border));
  border-radius: 0 8px 8px 0;
  color: var(--text-soft);
  background: color-mix(in srgb, var(--subject-color) 6%, var(--surface));
}

.editor-content :deep(.tiptap aside[data-topic-callout]) {
  margin: 14px 0;
  padding: 12px 15px;
  border: 1px solid color-mix(in srgb, var(--subject-color) 22%, var(--border));
  border-left: 4px solid var(--subject-color);
  border-radius: 9px;
  background: color-mix(in srgb, var(--subject-color) 6%, var(--surface));
}

.editor-content :deep(.tiptap aside[data-topic-callout]::before) {
  display: block;
  margin-bottom: 5px;
  color: var(--subject-color);
  content: 'Importante';
  font-size: 9px;
  font-weight: 700;
  letter-spacing: .08em;
  text-transform: uppercase;
}

.editor-content :deep(.tiptap aside[data-callout-kind='tip']::before) {
  content: 'Dica';
}

.editor-content :deep(.tiptap aside[data-callout-kind='observation']::before) {
  content: 'Observação';
}

.editor-content :deep(.tiptap aside[data-callout-kind='example']::before) {
  content: 'Exemplo';
}

.editor-content :deep(.tiptap aside[data-callout-kind='warning']::before) {
  content: 'Alerta';
}

.editor-content :deep(.tiptap aside[data-callout-kind='tip']) {
  --subject-color: #66866b;
}

.editor-content :deep(.tiptap aside[data-callout-kind='observation']) {
  --subject-color: #8e7aae;
}

.editor-content :deep(.tiptap aside[data-callout-kind='example']) {
  --subject-color: #7186a6;
}

.editor-content :deep(.tiptap aside[data-callout-kind='warning']) {
  --subject-color: #b66b59;
}

.editor-content :deep(.tiptap table) {
  width: 100%;
  max-width: 100%;
  border: 1px solid var(--border);
  border-radius: 9px;
  border-spacing: 0;
  overflow: hidden;
  table-layout: fixed;
}

.editor-content :deep(.tiptap .tableWrapper) {
  max-width: 100%;
  overflow-x: hidden;
}

.editor-content :deep(.tiptap th),
.editor-content :deep(.tiptap td) {
  min-width: 0;
  padding: 4px 8px;
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  text-align: left;
  vertical-align: top;
  line-height: 1.35;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.editor-content :deep(.tiptap th) {
  border-top: 3px solid var(--subject-color);
  color: var(--text);
  background: color-mix(in srgb, var(--subject-color) 8%, var(--surface));
  font-weight: 600;
}

.editor-content :deep(.tiptap tr > :last-child) {
  border-right: 0;
}

.editor-content :deep(.tiptap tr:last-child > *) {
  border-bottom: 0;
}

.editor-content :deep(.tiptap tr:nth-child(even) td) {
  background: color-mix(in srgb, var(--surface-soft) 55%, var(--surface));
}

.editor-content :deep(.tiptap img) {
  display: block;
  max-width: 100%;
  height: auto;
  border-radius: 9px;
}

.editor-content :deep(.tiptap [data-topic-image-row]) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 12px;
}

.editor-content :deep(.tiptap [data-topic-image-row] img) {
  min-width: 0;
  max-width: 100%;
}

.editor-content :deep(.tiptap hr) {
  border: 0;
  border-top: 1px solid #b8bdc4;
  margin: 1.3em 0;
}

.editor-content :deep(.tiptap hr[data-variant='accent']) {
  border-top: 4px solid var(--subject-color);
  border-radius: 2px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  clip-path: inset(50%);
}

@media (max-width: 768px) {
  .editor-content :deep(.tiptap) {
    font-size: 16px;
    line-height: 1.7;
  }

  .block-style-label select {
    height: 36px;
  }

  .tool-button {
    min-width: 34px;
    height: 34px;
  }
}

@container (max-width: 700px) {
  .editor-content :deep(.tiptap .tableWrapper) {
    width: 100%;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    padding-bottom: 6px;
    scrollbar-color: color-mix(in srgb, var(--subject-color) 45%, var(--border)) var(--surface-soft);
    scrollbar-width: thin;
    -webkit-overflow-scrolling: touch;
  }

  .editor-content :deep(.tiptap .tableWrapper::-webkit-scrollbar) {
    height: 6px;
  }

  .editor-content :deep(.tiptap .tableWrapper::-webkit-scrollbar-track) {
    border-radius: 6px;
    background: var(--surface-soft);
  }

  .editor-content :deep(.tiptap .tableWrapper::-webkit-scrollbar-thumb) {
    border-radius: 6px;
    background: color-mix(in srgb, var(--subject-color) 45%, var(--border));
  }

  .editor-content :deep(.tiptap table) {
    width: max-content !important;
    min-width: 100% !important;
    max-width: none !important;
    table-layout: auto !important;
  }

  .editor-content :deep(.tiptap table col) {
    width: auto !important;
  }

  .editor-content :deep(.tiptap th),
  .editor-content :deep(.tiptap td) {
    min-width: 120px;
    padding: 2px 8px;
    font-size: 12px;
    line-height: 1.25;
    overflow-wrap: break-word;
    word-break: normal;
  }

  .editor-content :deep(.tiptap tr[data-row-height]) {
    height: auto !important;
  }
}

@media (max-width: 600px) {
  .editor-content {
    min-height: 240px;
    padding: 14px 0 4px;
  }

  .editor-content :deep(.tiptap) {
    min-height: 215px;
  }

  .editor-content :deep(.tiptap [data-topic-image-row]) {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
