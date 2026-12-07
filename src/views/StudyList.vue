<script setup>
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { loadSubjects, subjects } from '@/data/subjects.js';
import { getErrorMessage, getSupabase } from '@/lib/supabase.js';

const items = ref([]);
const newItem = ref('');
const selectedSubjectId = ref('');
const filterSubjectId = ref('all');
const isLoading = ref(true);
const errorMessage = ref('');
const showEditDialog = ref(false);
const showDeleteDialog = ref(false);
const openMenuItemId = ref(null);
const editingItem = ref(null);
const itemToDelete = ref(null);
const editItemName = ref('');
const editSubjectId = ref('');
const isSavingEdit = ref(false);
const isDeletingItem = ref(false);
const editErrorMessage = ref('');
const deleteErrorMessage = ref('');

const filterSubjects = computed(() => {
  const counts = new Map();
  for (const item of items.value) {
    counts.set(item.subjectId, (counts.get(item.subjectId) ?? 0) + 1);
  }

  return subjects.value
    .filter((subject) => counts.has(subject.id))
    .map((subject) => ({
      id: subject.id,
      name: subject.name,
      color: subject.color,
      count: counts.get(subject.id),
    }));
});

const filteredItems = computed(() => {
  if (filterSubjectId.value === 'all') return items.value;
  return items.value.filter((item) => item.subjectId === filterSubjectId.value);
});

onMounted(loadData);

async function loadData() {
  errorMessage.value = '';
  try {
    const client = getSupabase();
    const [availableSubjects, result] = await Promise.all([
      loadSubjects(),
      client
        .from('itens_lista')
        .select('id,id_materia,titulo,status,posicao,materias(nome)')
        .order('posicao'),
    ]);
    if (result.error) throw result.error;
    items.value = (result.data ?? []).map((item) => ({
      id: item.id,
      subjectId: item.id_materia,
      subjectName: item.materias.nome,
      subjectColor: availableSubjects.find((subject) => subject.id === item.id_materia)?.color,
      name: item.titulo,
      done: item.status === 'concluido',
      position: item.posicao,
    }));
    if (!selectedSubjectId.value && availableSubjects.length) {
      selectedSubjectId.value = availableSubjects[0].id;
    }
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    isLoading.value = false;
  }
}

async function addItem() {
  const name = newItem.value.trim();
  if (!name || !selectedSubjectId.value) return;

  errorMessage.value = '';
  try {
    const client = getSupabase();
    const position = items.value.reduce((max, item) => Math.max(max, item.position), -1) + 1;
    const { data, error } = await client
      .from('itens_lista')
      .insert({
        id_materia: selectedSubjectId.value,
        titulo: name,
        status: 'pendente',
        posicao: position,
      })
      .select('id,id_materia,titulo,status,posicao,materias(nome)')
      .single();
    if (error) throw error;

    items.value.push({
      id: data.id,
      subjectId: data.id_materia,
      subjectName: data.materias.nome,
      subjectColor: subjects.value.find((subject) => subject.id === data.id_materia)?.color,
      name: data.titulo,
      done: data.status === 'concluido',
      position: data.posicao,
    });
    newItem.value = '';
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  }
}

function openEditDialog(item) {
  closeItemMenu();
  editingItem.value = item;
  editItemName.value = item.name;
  editSubjectId.value = item.subjectId;
  editErrorMessage.value = '';
  showEditDialog.value = true;
}

function closeEditDialog() {
  if (isSavingEdit.value) return;
  showEditDialog.value = false;
  editingItem.value = null;
  editErrorMessage.value = '';
}

async function saveItemChanges() {
  if (!editingItem.value) return;

  const name = editItemName.value.trim();
  if (!name) {
    editErrorMessage.value = 'Informe o nome do item.';
    return;
  }

  isSavingEdit.value = true;
  editErrorMessage.value = '';
  try {
    const { data, error } = await getSupabase()
      .from('itens_lista')
      .update({ titulo: name, id_materia: editSubjectId.value })
      .eq('id', editingItem.value.id)
      .select('id,id_materia,titulo,status,posicao,materias(nome)')
      .single();
    if (error) throw error;

    const itemIndex = items.value.findIndex((item) => item.id === data.id);
    if (itemIndex === -1) throw new Error('O item atualizado não foi encontrado na lista.');

    items.value[itemIndex] = {
      ...items.value[itemIndex],
      subjectId: data.id_materia,
      subjectName: data.materias.nome,
      subjectColor: subjects.value.find((subject) => subject.id === data.id_materia)?.color,
      name: data.titulo,
    };
    showEditDialog.value = false;
    editingItem.value = null;
  } catch (error) {
    editErrorMessage.value = getErrorMessage(error);
  } finally {
    isSavingEdit.value = false;
  }
}

function openDeleteDialog(item) {
  closeItemMenu();
  itemToDelete.value = item;
  deleteErrorMessage.value = '';
  showDeleteDialog.value = true;
}

function closeDeleteDialog() {
  if (isDeletingItem.value) return;
  showDeleteDialog.value = false;
  itemToDelete.value = null;
  deleteErrorMessage.value = '';
}

function toggleItemMenu(item) {
  openMenuItemId.value = openMenuItemId.value === item.id ? null : item.id;
}

function closeItemMenu() {
  openMenuItemId.value = null;
}

async function confirmDeleteItem() {
  if (!itemToDelete.value || isDeletingItem.value) return;

  isDeletingItem.value = true;
  deleteErrorMessage.value = '';
  try {
    const { error } = await getSupabase()
      .from('itens_lista')
      .delete()
      .eq('id', itemToDelete.value.id)
      .select('id')
      .single();
    if (error) throw error;

    const deletedItemId = itemToDelete.value.id;
    items.value = items.value.filter((item) => item.id !== deletedItemId);
    showDeleteDialog.value = false;
    itemToDelete.value = null;
  } catch (error) {
    deleteErrorMessage.value = getErrorMessage(error);
  } finally {
    isDeletingItem.value = false;
  }
}

async function updateStatus(item) {
  const updatedDone = item.done;
  item.isUpdating = true;
  errorMessage.value = '';
  try {
    const { error } = await getSupabase()
      .from('itens_lista')
      .update({ status: updatedDone ? 'concluido' : 'pendente' })
      .eq('id', item.id)
      .select('id')
      .single();
    if (error) throw error;
  } catch (error) {
    item.done = !updatedDone;
    errorMessage.value = getErrorMessage(error);
  } finally {
    item.isUpdating = false;
  }
}
</script>

<template>
  <section class="study-list-page" @click="closeItemMenu">
    <nav class="breadcrumb" aria-label="Caminho de navegação">
      <span>Seu espaço</span>
      <span class="breadcrumb-separator" aria-hidden="true">/</span>
      <span aria-current="page">Lista de estudos</span>
    </nav>

    <header class="list-header">
      <p class="page-eyebrow">Pequenos passos, grandes avanços</p>
      <h1 class="page-title">Minha lista de estudos</h1>
      <p class="page-subtitle">Anote o que você quer estudar e marque cada conquista pelo caminho.</p>
    </header>

    <section class="list-panel" aria-label="Itens para estudar">
      <p v-if="errorMessage" class="request-error" role="alert">{{ errorMessage }}</p>

      <form class="add-form" @submit.prevent="addItem">
        <label class="sr-only" for="study-item">Adicionar matéria ou tópico</label>
        <input
          id="study-item"
          v-model="newItem"
          type="text"
          maxlength="100"
          placeholder="Ex.: Revisar funções matemáticas"
          required
        />
        <label class="sr-only" for="study-subject">Matéria do item</label>
        <select id="study-subject" v-model="selectedSubjectId" required :disabled="!subjects.length">
          <option value="" disabled>Selecione uma matéria</option>
          <option v-for="subject in subjects" :key="subject.id" :value="subject.id">{{ subject.name }}</option>
        </select>
        <button class="primary-button" type="submit" :disabled="!subjects.length">
          <span aria-hidden="true">+</span> Adicionar item
        </button>
      </form>

      <div v-if="!subjects.length && !isLoading && !errorMessage" class="list-hint">
        Cadastre uma matéria antes de adicionar itens à lista.
        <RouterLink :to="{ name: 'subjects' }">Criar matéria</RouterLink>
      </div>

      <div v-if="!isLoading && items.length" class="subject-filter-bar" role="group" aria-label="Filtrar itens por matéria">
        <button
          class="filter-chip"
          :class="{ active: filterSubjectId === 'all' }"
          type="button"
          :aria-pressed="filterSubjectId === 'all'"
          @click="filterSubjectId = 'all'"
        >
          <span>Todas</span>
          <span class="filter-count">{{ items.length }}</span>
        </button>
        <button
          v-for="subject in filterSubjects"
          :key="subject.id"
          class="filter-chip"
          :class="{ active: filterSubjectId === subject.id }"
          :style="{ '--subject-color': subject.color || 'var(--accent)' }"
          type="button"
          :aria-pressed="filterSubjectId === subject.id"
          @click="filterSubjectId = subject.id"
        >
          <span class="filter-dot" aria-hidden="true"></span>
          <span>{{ subject.name }}</span>
          <span class="filter-count">{{ subject.count }}</span>
        </button>
      </div>

      <div v-if="isLoading" class="empty-state" role="status">Carregando sua lista...</div>
      <ul v-else-if="filteredItems.length" class="study-items">
        <li
          v-for="(item, index) in filteredItems"
          :key="item.id"
          class="study-item"
          :class="{ completed: item.done, 'menu-open': openMenuItemId === item.id }"
          :style="{ '--subject-color': item.subjectColor || 'var(--accent)' }"
        >
          <span class="topic-index" aria-hidden="true">
            <span>{{ String(index + 1).padStart(2, '0') }}</span>
          </span>
          <label class="item-label">
            <input v-model="item.done" type="checkbox" :disabled="item.isUpdating" @change="updateStatus(item)" />
            <span class="custom-checkbox" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                <path d="m3.5 8 3 3 6-6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </span>
            <span class="item-name">{{ item.name }}</span>
          </label>
          <div class="item-meta">
            <span class="item-subject">{{ item.subjectName }}</span>
            <div class="item-actions">
              <div class="item-menu-wrap" @keydown.esc.stop.prevent="closeItemMenu">
                <button
                  class="item-action-button"
                  type="button"
                  :aria-label="`Mais opções para ${item.name}`"
                  :aria-expanded="openMenuItemId === item.id"
                  aria-haspopup="menu"
                  :disabled="item.isUpdating"
                  @click.stop="toggleItemMenu(item)"
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <circle cx="8" cy="3" r="1.3" />
                    <circle cx="8" cy="8" r="1.3" />
                    <circle cx="8" cy="13" r="1.3" />
                  </svg>
                </button>
                <div v-if="openMenuItemId === item.id" class="item-menu" role="menu">
                  <button type="button" role="menuitem" @click="openEditDialog(item)">Editar</button>
                  <button
                    class="item-menu-delete"
                    type="button"
                    role="menuitem"
                    @click="openDeleteDialog(item)"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            </div>
          </div>
        </li>
      </ul>

      <div v-else-if="items.length && !errorMessage" class="empty-state">
        <h2>Nenhum item nesta matéria</h2>
        <p>Você não tem itens cadastrados para o filtro selecionado.</p>
        <button class="secondary-button" type="button" @click="filterSubjectId = 'all'">
          Mostrar todas as matérias
        </button>
      </div>

      <div v-else-if="!errorMessage" class="empty-state">
        <h2>Sua lista está vazia</h2>
        <p>Adicione uma matéria ou tópico para organizar seus próximos estudos.</p>
      </div>
    </section>

    <div
      v-if="showEditDialog"
      class="item-modal-backdrop"
      @click.self="closeEditDialog"
      @keydown.esc="closeEditDialog"
    >
      <section
        class="item-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-item-title"
      >
        <div class="item-modal-heading">
          <div>
            <p class="page-eyebrow">Lista de estudos</p>
            <h2 id="edit-item-title">Editar item</h2>
          </div>
          <button
            class="item-modal-close"
            type="button"
            aria-label="Fechar"
            :disabled="isSavingEdit"
            @click="closeEditDialog"
          >
            ×
          </button>
        </div>
        <form class="item-modal-form" @submit.prevent="saveItemChanges">
          <p v-if="editErrorMessage" class="modal-error" role="alert">{{ editErrorMessage }}</p>
          <label for="edit-item-name">Nome do item</label>
          <input
            id="edit-item-name"
            v-model="editItemName"
            type="text"
            maxlength="100"
            required
            autofocus
          />
          <label for="edit-item-subject">Matéria</label>
          <select id="edit-item-subject" v-model="editSubjectId" required>
            <option v-for="subject in subjects" :key="subject.id" :value="subject.id">
              {{ subject.name }}
            </option>
          </select>
          <div class="item-modal-actions">
            <button class="secondary-button" type="button" :disabled="isSavingEdit" @click="closeEditDialog">
              Cancelar
            </button>
            <button class="primary-button" type="submit" :disabled="isSavingEdit">
              {{ isSavingEdit ? 'Salvando...' : 'Salvar alterações' }}
            </button>
          </div>
        </form>
      </section>
    </div>

    <div
      v-if="showDeleteDialog"
      class="item-modal-backdrop"
      @click.self="closeDeleteDialog"
      @keydown.esc="closeDeleteDialog"
    >
      <section
        class="item-modal delete-item-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-item-title"
      >
        <div class="item-modal-heading">
          <div>
            <p class="page-eyebrow">Ação permanente</p>
            <h2 id="delete-item-title">Excluir item?</h2>
          </div>
          <button
            class="item-modal-close"
            type="button"
            aria-label="Fechar"
            :disabled="isDeletingItem"
            @click="closeDeleteDialog"
          >
            ×
          </button>
        </div>
        <p class="delete-item-copy">
          O item <strong>{{ itemToDelete?.name }}</strong> será removido da sua lista.
        </p>
        <p v-if="deleteErrorMessage" class="modal-error" role="alert">
          Não foi possível excluir o item: {{ deleteErrorMessage }}
        </p>
        <div class="item-modal-actions">
          <button class="secondary-button" type="button" :disabled="isDeletingItem" @click="closeDeleteDialog">
            Cancelar
          </button>
          <button class="danger-button" type="button" :disabled="isDeletingItem" @click="confirmDeleteItem">
            {{ isDeletingItem ? 'Excluindo...' : 'Excluir item' }}
          </button>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.list-header {
  margin-bottom: 27px;
}

.page-title {
  margin: 8px 0 0;
  color: var(--text);
  font: 500 clamp(31px, 3.2vw, 42px)/1.15 var(--font-title);
  letter-spacing: -.035em;
}

.page-subtitle {
  margin: 9px 0 0;
  color: var(--text-soft);
  font-size: 12px;
  line-height: 1.6;
}

.list-panel {
  overflow: visible;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  box-shadow: var(--shadow-card);
}

.add-form {
  display: flex;
  gap: 9px;
  padding: 19px 22px;
  border-bottom: 1px solid var(--border);
}

.add-form input {
  min-width: 0;
  min-height: 42px;
  flex: 1;
  padding: 0 13px;
  border: 1px solid var(--border);
  border-radius: 9px;
  color: var(--text);
  background: var(--bg);
  font-size: 11px;
}

.add-form select {
  min-width: 150px;
  min-height: 42px;
  padding: 0 11px;
  border: 1px solid var(--border);
  border-radius: 9px;
  color: var(--text);
  background: var(--bg);
  font-size: 10px;
}

.add-form select:disabled {
  cursor: not-allowed;
  opacity: .65;
}

.list-hint {
  padding: 14px 22px;
  border-bottom: 1px solid var(--border);
  color: var(--text-soft);
  font-size: 10px;
}

.list-hint a {
  margin-left: 5px;
  color: var(--accent);
  font-weight: 600;
}

.add-form input::placeholder {
  color: var(--muted);
}

.subject-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 13px 22px;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface-soft) 35%, var(--surface));
}

.filter-chip {
  display: inline-flex;
  min-height: 32px;
  align-items: center;
  gap: 7px;
  padding: 0 11px;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text-soft);
  background: var(--surface);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color .18s ease, background .18s ease, color .18s ease, transform .18s ease;
}

.filter-chip:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--subject-color, var(--accent)) 36%, var(--border));
  color: var(--text);
}

.filter-chip.active {
  border-color: color-mix(in srgb, var(--subject-color, var(--accent)) 45%, var(--border));
  color: var(--subject-color, var(--accent));
  background: color-mix(in srgb, var(--subject-color, var(--accent)) 11%, var(--surface));
  font-weight: 600;
}

:global(:root[data-theme='dark']) .filter-chip.active {
  color: color-mix(in srgb, var(--subject-color, var(--accent)) 65%, white);
}

.filter-dot {
  width: 7px;
  height: 7px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--subject-color, var(--accent));
}

.filter-count {
  padding: 1px 6px;
  border-radius: 999px;
  color: var(--muted);
  background: var(--surface-soft);
  font-size: 9px;
  font-weight: 600;
}

.filter-chip.active .filter-count {
  color: inherit;
  background: color-mix(in srgb, var(--subject-color, var(--accent)) 14%, transparent);
}

.study-items {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
  padding: 18px 22px 22px;
  list-style: none;
}

.study-item {
  position: relative;
  display: grid;
  min-width: 0;
  min-height: 94px;
  grid-template-columns: 38px minmax(0, 1fr);
  grid-template-areas:
    "index label"
    "index meta";
  align-items: center;
  column-gap: 13px;
  row-gap: 8px;
  overflow: visible;
  padding: 14px 15px 14px 17px;
  border: 1px solid var(--border);
  border-radius: 15px;
  background: linear-gradient(
    115deg,
    color-mix(in srgb, var(--subject-color) 7%, var(--surface)),
    var(--surface) 62%
  );
  box-shadow: 0 3px 12px rgb(34 28 45 / 4%);
  transition: border-color .2s ease, transform .2s ease, box-shadow .2s ease, background .2s ease;
}

.study-item::before {
  position: absolute;
  top: 13px;
  bottom: 13px;
  left: 0;
  width: 3px;
  border-radius: 0 4px 4px 0;
  background: color-mix(in srgb, var(--subject-color) 70%, transparent);
  content: '';
}

.study-item:hover {
  transform: translateY(-3px);
  border-color: color-mix(in srgb, var(--subject-color) 38%, var(--border));
  box-shadow: 0 10px 24px color-mix(in srgb, var(--subject-color) 10%, transparent);
}

.topic-index {
  grid-area: index;
  align-self: center;
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--subject-color) 16%, var(--border));
  border-radius: 12px;
  color: var(--subject-color);
  background: color-mix(in srgb, var(--subject-color) 9%, var(--surface));
  font: 650 13px var(--font-title);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 28%);
}

:global(:root[data-theme='dark']) .topic-index {
  color: color-mix(in srgb, var(--subject-color) 60%, white);
}

.item-label {
  grid-area: label;
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 9px;
  cursor: pointer;
}

.item-label input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.custom-checkbox {
  display: grid;
  width: 20px;
  height: 20px;
  flex: 0 0 auto;
  place-items: center;
  border: 1.5px solid color-mix(in srgb, var(--subject-color) 32%, var(--border));
  border-radius: 7px;
  color: transparent;
  background: var(--surface);
  transition: background .18s ease, color .18s ease, border-color .18s ease, transform .18s ease;
}

.item-label input:checked + .custom-checkbox {
  transform: scale(.96);
  border-color: var(--subject-color);
  color: #fff;
  background: var(--subject-color);
}

.item-label input:focus-visible + .custom-checkbox {
  outline: 3px solid color-mix(in srgb, var(--subject-color) 38%, transparent);
  outline-offset: 2px;
}

.item-name {
  min-width: 0;
  overflow: hidden;
  color: var(--text);
  font: 550 15px/1.45 var(--font-title);
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color .18s ease;
}

.completed .item-name {
  color: var(--muted);
  text-decoration: line-through;
  text-decoration-color: color-mix(in srgb, var(--subject-color) 55%, var(--muted));
}

.item-meta {
  grid-area: meta;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  width: 100%;
}

.item-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 5px;
}

.item-action-button {
  display: grid;
  width: 29px;
  height: 29px;
  flex: 0 0 auto;
  place-items: center;
  border: 1px solid var(--border);
  border-radius: 9px;
  color: var(--muted);
  background: color-mix(in srgb, var(--surface) 85%, transparent);
  cursor: pointer;
  transition: color .18s ease, border-color .18s ease, background .18s ease;
}

.item-action-button:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--subject-color) 35%, var(--border));
  color: var(--subject-color);
  background: color-mix(in srgb, var(--subject-color) 8%, var(--surface));
}

.item-menu-wrap {
  position: relative;
}

.study-item.menu-open {
  z-index: 5;
}

.item-menu {
  position: absolute;
  z-index: 6;
  top: calc(100% + 6px);
  right: 0;
  display: grid;
  min-width: 132px;
  gap: 3px;
  padding: 5px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  box-shadow: 0 10px 24px rgb(34 28 45 / 14%);
}

.item-menu button {
  min-height: 34px;
  padding: 0 10px;
  border: 0;
  border-radius: 7px;
  color: var(--text-soft);
  background: transparent;
  font-size: 10px;
  text-align: left;
  cursor: pointer;
}

.item-menu button:hover {
  color: var(--text);
  background: var(--surface-raised);
}

.item-menu .item-menu-delete {
  color: #b54747;
}

.item-menu .item-menu-delete:hover {
  color: #9d3838;
  background: color-mix(in srgb, #b54747 8%, var(--surface));
}

.item-action-button:disabled {
  cursor: not-allowed;
  opacity: .5;
}

.item-subject {
  min-width: 0;
  max-width: 100%;
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  overflow: hidden;
  color: var(--muted);
  font-size: 10px;
  font-weight: 550;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-subject::before {
  width: 6px;
  height: 6px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--subject-color);
  content: '';
}

.completed {
  background: linear-gradient(
    115deg,
    color-mix(in srgb, var(--subject-color) 5%, var(--surface)),
    var(--surface) 62%
  );
}

@media (max-width: 850px) {
  .study-items {
    grid-template-columns: minmax(0, 1fr);
  }

  .add-form {
    flex-wrap: wrap;
  }

  .add-form input {
    flex: 1 1 100%;
  }

  .add-form select,
  .add-form .primary-button {
    flex: 1 1 auto;
  }
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (max-width: 520px) {
  .add-form {
    align-items: stretch;
    flex-direction: column;
    padding: 15px;
  }

  .add-form .primary-button,
  .add-form select {
    width: 100%;
  }

  .study-items {
    padding: 15px;
  }

  .subject-filter-bar {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding: 12px 15px;
    scrollbar-width: none;
  }

  .subject-filter-bar::-webkit-scrollbar {
    display: none;
  }

  .filter-chip {
    flex: 0 0 auto;
  }

  .study-item {
    min-height: 80px;
    padding: 12px 12px 12px 14px;
  }

  .study-item {
    min-height: 92px;
    grid-template-columns: 34px minmax(0, 1fr);
    gap: 9px;
  }

  .topic-index {
    width: 34px;
    height: 34px;
  }

  .item-subject {
    font-size: 8px;
  }

  .item-action-button {
    width: 27px;
    height: 27px;
  }
}

.item-modal-backdrop {
  position: fixed;
  z-index: 30;
  inset: 0;
  display: grid;
  place-items: center;
  overflow-y: auto;
  padding: 18px;
  background: rgb(31 20 34 / 48%);
  backdrop-filter: blur(4px);
}

.item-modal {
  width: min(100%, 460px);
  max-height: min(90vh, 620px);
  overflow-y: auto;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: 15px;
  background: var(--surface);
  box-shadow: 0 24px 70px rgb(21 12 23 / 25%);
}

.item-modal-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 20px;
}

.item-modal-heading .page-eyebrow {
  margin: 0;
}

.item-modal-heading h2 {
  margin: 5px 0 0;
  color: var(--text);
  font: 500 23px/1.2 var(--font-title);
}

.item-modal-close {
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 auto;
  place-items: center;
  border: 1px solid var(--border);
  border-radius: 50%;
  color: var(--text-soft);
  background: var(--surface);
  font-size: 18px;
  cursor: pointer;
}

.item-modal-close:disabled {
  cursor: wait;
  opacity: .6;
}

.item-modal-form {
  display: grid;
  gap: 9px;
}

.item-modal-form label {
  color: var(--text-soft);
  font-size: 10px;
  font-weight: 600;
}

.item-modal-form input,
.item-modal-form select {
  width: 100%;
  min-height: 42px;
  padding: 0 11px;
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text);
  background: var(--bg);
  font-size: 11px;
}

.item-modal-form input:focus,
.item-modal-form select:focus {
  border-color: var(--accent);
  outline: 0;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 15%, transparent);
}

.item-modal-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 9px;
  margin-top: 13px;
}

.delete-item-copy {
  margin: 0 0 16px;
  color: var(--text-soft);
  font-size: 11px;
  line-height: 1.6;
}

.delete-item-copy strong {
  color: var(--text);
}

.modal-error {
  margin: 0 0 10px;
  color: #b54747;
  font-size: 10px;
  line-height: 1.5;
}

.danger-button {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  justify-content: center;
  padding: 0 15px;
  border: 1px solid #b54747;
  border-radius: 8px;
  color: #fff;
  background: #b54747;
  font-size: 10px;
  font-weight: 650;
  cursor: pointer;
}

.danger-button:hover:not(:disabled) {
  background: #9d3838;
}

.danger-button:disabled {
  cursor: wait;
  opacity: .65;
}

@media (max-width: 480px) {
  .item-modal {
    padding: 20px;
  }

  .item-modal-actions {
    justify-content: stretch;
  }

  .item-modal-actions button {
    flex: 1;
  }
}
</style>
