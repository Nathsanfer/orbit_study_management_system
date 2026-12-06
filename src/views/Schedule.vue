<script setup>
import { computed, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { loadStudySessions } from '@/data/study.js';
import { getErrorMessage } from '@/lib/supabase.js';
import { getSubjectIcon } from '@/lib/icons.js';

const weekOffset = ref(0);
const selectedDate = ref(new Date());
const sessions = ref([]);
const isLoading = ref(true);
const errorMessage = ref('');

const weekdayNames = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const fullWeekdayNames = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'];

function getWeekStart(offset = 0) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + offset * 7);
  return date;
}

function formatWeekRange(startDate, endDate) {
  const sameMonth = startDate.getMonth() === endDate.getMonth();
  const start = startDate.toLocaleDateString('pt-BR', {
    day: 'numeric',
    ...(sameMonth ? {} : { month: 'short' }),
  });
  const end = endDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `${start} – ${end}`;
}

const weekDays = computed(() => {
  const firstDay = getWeekStart(weekOffset.value);
  return weekdayNames.map((label, index) => {
    const date = new Date(firstDay);
    date.setDate(firstDay.getDate() + index);
    return {
      label,
      fullLabel: fullWeekdayNames[index],
      date,
      weekday: date.getDay(),
    };
  });
});

async function loadWeekSessions() {
  isLoading.value = true;
  errorMessage.value = '';
  try {
    const start = weekDays.value[0].date;
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    sessions.value = await loadStudySessions(start, end);
  } catch (error) {
    errorMessage.value = getErrorMessage(error);
  } finally {
    isLoading.value = false;
  }
}

watch(weekOffset, loadWeekSessions, { immediate: true });

const weekRange = computed(() =>
  formatWeekRange(weekDays.value[0].date, weekDays.value[6].date),
);

const todayString = computed(() => new Date().toDateString());

function isToday(date) {
  return date.toDateString() === todayString.value;
}

const selectedDayLabel = computed(() => {
  const label = selectedDate.value.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return label.charAt(0).toLocaleUpperCase('pt-BR') + label.slice(1);
});

const daySessions = computed(() =>
  sessions.value.filter((session) =>
    session.startedAt.toDateString() === selectedDate.value.toDateString(),
  ),
);

const activeDaysCount = computed(() => {
  const uniqueDays = new Set(sessions.value.map((session) => session.startedAt.toDateString()));
  return uniqueDays.size;
});

const weeklyMinutes = computed(() => sessions.value.reduce((total, session) => total + session.minutes, 0));
const weeklyDuration = computed(() => formatDuration(weeklyMinutes.value));
const sessionTime = (date) => date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function formatDuration(totalMinutes) {
  const minutes = Math.max(0, Math.floor(Number(totalMinutes) || 0));
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return `${minutes} min`;
  return remainder ? `${hours}h ${remainder}min` : `${hours}h`;
}

function formatStatusLabel(status) {
  if (!status) return 'Registrada';
  if (status === 'em_andamento') return 'Em andamento';
  if (status === 'concluida' || status === 'finalizada') return 'Concluída';
  if (status === 'pausada') return 'Pausada';
  const normalized = status.replaceAll('_', ' ');
  return normalized.charAt(0).toLocaleUpperCase('pt-BR') + normalized.slice(1);
}

function getSessionEnd(session) {
  const end = session.endedAt
    ?? (session.status === 'em_andamento'
      ? new Date()
      : new Date(session.startedAt.getTime() + session.minutes * 60_000));
  return sessionTime(end);
}

function selectDay(day) {
  selectedDate.value = new Date(day.date);
}

function changeWeek(offset) {
  weekOffset.value += offset;
  selectedDate.value = getWeekStart(weekOffset.value);
}

function goToCurrentWeek() {
  weekOffset.value = 0;
  selectedDate.value = new Date();
}
</script>

<template>
  <section class="schedule-page">
    <nav class="breadcrumb" aria-label="Caminho de navegação">
      <span>Seu espaço</span>
      <span class="breadcrumb-separator" aria-hidden="true">/</span>
      <span aria-current="page">Cronograma</span>
    </nav>

    <header class="schedule-header">
      <div>
        <p class="page-eyebrow">Organize seu ritmo</p>
        <h1 class="schedule-title">Cronograma de estudos</h1>
        <p class="schedule-subtitle">Acompanhe sua constância semanal e revise cada sessão registrada.</p>
      </div>
      <div class="week-controls" aria-label="Navegar entre semanas">
        <button class="week-arrow" type="button" aria-label="Semana anterior" @click="changeWeek(-1)">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="m10 3-5 5 5 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <span class="week-range">{{ weekRange }}</span>
        <button class="week-arrow" type="button" aria-label="Próxima semana" @click="changeWeek(1)">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="m6 3 5 5-5 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <button
          class="today-button"
          :class="{ 'is-current': weekOffset === 0 && isToday(selectedDate) }"
          type="button"
          @click="goToCurrentWeek"
        >
          Hoje
        </button>
      </div>
    </header>

    <section class="week-summary" aria-label="Resumo da semana">
      <div class="summary-metric">
        <span class="summary-label">Sessões</span>
        <div class="summary-value">
          <strong>{{ sessions.length }}</strong>
          <span>{{ sessions.length === 1 ? 'na semana' : 'na semana' }}</span>
        </div>
      </div>
      <div class="summary-divider" aria-hidden="true">
        <span>✦</span>
      </div>
      <div class="summary-metric">
        <span class="summary-label">Constância</span>
        <div class="summary-value">
          <strong>{{ activeDaysCount }}/7</strong>
          <span>{{ activeDaysCount === 1 ? 'dia ativo' : 'dias ativos' }}</span>
        </div>
      </div>
      <div class="summary-divider" aria-hidden="true">
        <span>✦</span>
      </div>
      <div class="summary-metric summary-hours">
        <span class="summary-label">Tempo acumulado</span>
        <div class="summary-value">
          <strong>{{ weeklyDuration }}</strong>
          <span>total registrado</span>
        </div>
      </div>
    </section>

    <div class="week-strip" role="group" aria-label="Escolha um dia da semana">
      <button
        v-for="day in weekDays"
        :key="day.date.toISOString()"
        class="day-button"
        :class="{
          'day-button-active': day.date.toDateString() === selectedDate.toDateString(),
          'day-button-today': isToday(day.date),
        }"
        type="button"
        :aria-label="`${day.fullLabel}, ${day.date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}`"
        :aria-pressed="day.date.toDateString() === selectedDate.toDateString()"
        @click="selectDay(day)"
      >
        <span class="day-label">{{ day.label }}</span>
        <strong>{{ day.date.getDate() }}</strong>
        <i
          v-if="sessions.some((session) => session.startedAt.toDateString() === day.date.toDateString())"
          class="day-session-dot"
          aria-hidden="true"
        ></i>
      </button>
    </div>

    <section class="day-agenda">
      <div class="agenda-heading">
        <div>
          <p class="page-eyebrow">Sessões do dia</p>
          <h2>{{ selectedDayLabel }}</h2>
        </div>
        <span class="agenda-count">
          {{ daySessions.length }} {{ daySessions.length === 1 ? 'sessão' : 'sessões' }}
        </span>
      </div>

      <p v-if="errorMessage" class="request-error" role="alert">{{ errorMessage }}</p>
      <div v-if="isLoading" class="empty-state" role="status">Carregando sessões...</div>
      <div v-else-if="errorMessage" class="empty-state">Não foi possível carregar as sessões.</div>

      <div v-else-if="daySessions.length" class="session-list">
        <RouterLink
          v-for="session in daySessions"
          :key="session.id"
          class="session-card"
          :style="{ '--subject-color': session.subject.color }"
          :to="{ name: 'topic-detail', params: { subjectId: session.subject.id, topicId: session.topicId } }"
        >
          <div class="session-time">
            <strong>{{ sessionTime(session.startedAt) }}</strong>
            <span>{{ getSessionEnd(session) }}</span>
          </div>
          <div class="session-subject-mark" aria-hidden="true">
            <component :is="getSubjectIcon(session.subject.icon)" :size="20" :stroke-width="1.7" />
          </div>
          <div class="session-copy">
            <div class="session-meta-top">
              <span class="session-subject">{{ session.subject.name }}</span>
              <span class="session-status-pill" :class="session.status">
                <span class="status-dot" aria-hidden="true"></span>
                {{ formatStatusLabel(session.status) }}
              </span>
            </div>
            <h3>{{ session.topic }}</h3>
            <span class="session-duration">Duração de {{ formatDuration(session.minutes) }}</span>
          </div>
          <span class="session-arrow" aria-hidden="true">→</span>
        </RouterLink>
      </div>

      <div v-else class="rest-card">
        <span class="rest-mark" aria-hidden="true">☼</span>
        <div>
          <h3>Dia livre de registros</h3>
          <p>Quando você iniciar e salvar uma sessão em algum tópico, ela aparecerá aqui.</p>
        </div>
      </div>
    </section>
  </section>
</template>

<style scoped>
.schedule-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 24px;
}

.schedule-title {
  margin: 8px 0 0;
  color: var(--text);
  font: 500 clamp(26px, 4vw, 42px)/1.15 var(--font-title);
  letter-spacing: -.035em;
}

.schedule-subtitle {
  margin: 9px 0 0;
  color: var(--text-soft);
  font-size: 12px;
  line-height: 1.6;
}

.week-controls {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px;
  border: 1px solid var(--border);
  border-radius: 13px;
  background: var(--surface);
  box-shadow: var(--shadow-card);
}

.week-arrow,
.today-button {
  display: grid;
  min-width: 34px;
  height: 34px;
  place-items: center;
  border: 0;
  border-radius: 9px;
  color: var(--text-soft);
  background: transparent;
  cursor: pointer;
  transition: color .18s ease, background .18s ease;
}

.week-arrow:hover,
.today-button:hover {
  color: var(--accent);
  background: var(--accent-soft);
}

.week-range {
  min-width: 145px;
  padding-inline: 4px;
  color: var(--text);
  font-size: 11px;
  font-weight: 600;
  text-align: center;
  text-transform: capitalize;
}

.today-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 48px;
  margin-left: 2px;
  padding: 0 10px;
  border-left: 1px solid var(--border);
  border-radius: 0 8px 8px 0;
  font-size: 10px;
  font-weight: 600;
}

.today-button.is-current {
  color: var(--accent);
}

.week-summary {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  overflow: hidden;
  margin-bottom: 20px;
  padding: 20px 24px;
  border: 1px solid color-mix(in srgb, var(--accent) 16%, var(--border));
  border-radius: 16px;
  background:
    radial-gradient(circle at top right, color-mix(in srgb, var(--c-apricot) 20%, transparent), transparent 55%),
    linear-gradient(125deg, color-mix(in srgb, var(--accent) 6%, var(--surface)), var(--surface) 65%);
  box-shadow: var(--shadow-card);
}

.summary-metric {
  min-width: 0;
}

.summary-label {
  display: block;
  margin-bottom: 6px;
  color: var(--muted);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: .1em;
  text-transform: uppercase;
}

.summary-value {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
}

.week-summary strong {
  color: var(--text);
  font: 500 24px/1.1 var(--font-title);
}

.summary-value span {
  color: var(--text-soft);
  font: 400 11px var(--font-body);
}

.summary-divider {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding-inline: 6px;
  color: color-mix(in srgb, var(--accent) 34%, transparent);
  font-size: 14px;
}

.summary-hours {
  text-align: right;
}

.summary-hours .summary-value {
  justify-content: flex-end;
}

.summary-hours strong {
  color: var(--accent);
}

.week-strip {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 30px;
}

.day-button {
  position: relative;
  display: grid;
  min-height: 84px;
  justify-items: center;
  align-content: center;
  gap: 6px;
  padding: 8px 4px 12px;
  border: 1px solid var(--border);
  border-radius: 14px;
  color: var(--muted);
  background: var(--surface);
  box-shadow: 0 4px 14px rgb(55 32 42 / 3%);
  cursor: pointer;
  transition: transform .18s ease, border-color .18s ease, background .18s ease, color .18s ease, box-shadow .18s ease;
}

.day-button:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--accent) 35%, var(--border));
  box-shadow: var(--shadow-card);
}

.day-button-today:not(.day-button-active) {
  border-color: color-mix(in srgb, var(--accent) 42%, var(--border));
  background: color-mix(in srgb, var(--accent) 4%, var(--surface));
}

.day-label {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: .06em;
  text-transform: uppercase;
}

.day-button strong {
  color: var(--text);
  font: 500 20px/1 var(--font-title);
}

.day-session-dot {
  position: absolute;
  bottom: 8px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--c-apricot);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--c-apricot) 25%, transparent);
}

.day-button-active {
  border-color: var(--accent);
  color: var(--accent);
  background: linear-gradient(155deg, var(--accent), color-mix(in srgb, var(--accent) 82%, #241a20));
  box-shadow: 0 10px 22px color-mix(in srgb, var(--accent) 26%, transparent);
}

.day-button-active .day-label,
.day-button-active strong {
  color: #fffafc;
}

.day-button-active .day-session-dot {
  background: var(--c-apricot);
  box-shadow: 0 0 0 2px rgb(255 255 255 / 24%);
}

:global(:root[data-theme='dark']) .day-button-active .day-label,
:global(:root[data-theme='dark']) .day-button-active strong {
  color: #241a20;
}

:global(:root[data-theme='dark']) .day-button-active .day-session-dot {
  background: #241a20;
  box-shadow: none;
}

.agenda-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}

.agenda-heading .page-eyebrow {
  margin: 0;
}

.agenda-heading h2 {
  margin: 6px 0 0;
  color: var(--text);
  font: 500 clamp(21px, 3vw, 25px)/1.2 var(--font-title);
  text-transform: capitalize;
}

.agenda-count {
  flex: 0 0 auto;
  padding: 6px 11px;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text-soft);
  background: var(--surface);
  font-size: 10px;
  font-weight: 500;
}

.session-list {
  display: grid;
  gap: 11px;
}

.session-card {
  position: relative;
  display: flex;
  min-height: 92px;
  align-items: center;
  gap: 16px;
  overflow: hidden;
  padding: 16px 18px 16px 21px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: linear-gradient(
    115deg,
    color-mix(in srgb, var(--subject-color) 5%, var(--surface)),
    var(--surface) 40%
  );
  box-shadow: var(--shadow-card);
  text-decoration: none;
  transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease;
}

.session-card::before {
  content: '';
  position: absolute;
  inset: 12px auto 12px 0;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--subject-color);
}

.session-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--subject-color) 42%, var(--border));
  box-shadow: 0 10px 24px color-mix(in srgb, var(--subject-color) 10%, transparent);
}

.session-time {
  display: grid;
  min-width: 54px;
  gap: 3px;
  padding-right: 12px;
  border-right: 1px solid var(--border);
}

.session-time strong {
  color: var(--text);
  font-size: 11px;
  font-weight: 650;
}

.session-time span {
  color: var(--muted);
  font-size: 9px;
}

.session-subject-mark {
  display: grid;
  width: 42px;
  height: 42px;
  flex: 0 0 auto;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--subject-color) 22%, transparent);
  border-radius: 12px;
  color: var(--subject-color);
  background: color-mix(in srgb, var(--subject-color) 11%, var(--surface));
}

.session-copy {
  min-width: 0;
  flex: 1;
}

.session-meta-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.session-subject {
  color: var(--subject-color);
  font-size: 10px;
  font-weight: 650;
}

.session-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  color: var(--text-soft);
  background: var(--surface-soft);
  font-size: 9px;
  font-weight: 500;
}

.session-status-pill.em_andamento {
  color: var(--accent);
  background: var(--accent-soft);
}

.status-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  opacity: .75;
}

.session-copy h3 {
  overflow: hidden;
  margin: 5px 0 3px;
  color: var(--text);
  font: 500 17px/1.25 var(--font-title);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.session-duration {
  color: var(--muted);
  font-size: 10px;
}

.session-arrow {
  color: var(--muted);
  font-size: 16px;
  transition: transform .18s ease, color .18s ease;
}

.session-card:hover .session-arrow {
  transform: translateX(3px);
  color: var(--subject-color);
}

.rest-card {
  display: flex;
  align-items: center;
  gap: 15px;
  min-height: 108px;
  padding: 22px;
  border: 1px dashed color-mix(in srgb, var(--accent) 22%, var(--border));
  border-radius: 14px;
  background: var(--surface);
  box-shadow: var(--shadow-card);
}

.rest-mark {
  display: grid;
  width: 44px;
  height: 44px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 13px;
  color: var(--accent);
  background: color-mix(in srgb, var(--c-apricot) 26%, var(--surface));
  font-size: 20px;
}

.rest-card h3 {
  margin: 0 0 5px;
  color: var(--text);
  font: 500 18px var(--font-title);
}

.rest-card p {
  margin: 0;
  color: var(--text-soft);
  font-size: 11px;
  line-height: 1.6;
}

:global(:root[data-theme='dark']) .session-subject-mark,
:global(:root[data-theme='dark']) .session-subject {
  color: color-mix(in srgb, var(--subject-color) 62%, white);
}

:global(:root[data-theme='dark']) .rest-mark {
  color: var(--c-apricot);
  background: color-mix(in srgb, var(--c-apricot) 14%, var(--surface));
}

@media (max-width: 1050px) {
  .schedule-header {
    align-items: flex-start;
    flex-direction: column;
  }
}

@media (max-width: 900px) {
  .week-summary {
    gap: 12px;
    padding: 18px 20px;
  }

  .summary-divider {
    padding-inline: 2px;
  }
}

@media (max-width: 720px) {
  .week-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    padding: 12px;
  }

  .summary-metric {
    padding: 12px 13px;
    border: 1px solid color-mix(in srgb, var(--border) 75%, transparent);
    border-radius: 12px;
    background: color-mix(in srgb, var(--surface) 78%, transparent);
  }

  .summary-divider {
    display: none;
  }

  .summary-hours {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    text-align: left;
  }

  .summary-hours .summary-label {
    margin-bottom: 0;
  }

  .summary-hours .summary-value {
    justify-content: flex-end;
    text-align: right;
  }

  .summary-hours .summary-value span {
    display: none;
  }

  .week-strip {
    gap: 6px;
    margin-bottom: 24px;
  }

  .day-button {
    min-height: 70px;
    border-radius: 12px;
  }

  .day-button strong {
    font-size: 17px;
  }

  .session-card {
    gap: 12px;
    padding: 14px 14px 14px 17px;
  }
}

@media (max-width: 480px) {
  .schedule-header {
    gap: 16px;
    margin-bottom: 18px;
  }

  .week-controls {
    width: 100%;
    justify-content: space-between;
  }

  .week-range {
    min-width: 0;
    flex: 1;
  }

  .week-summary strong {
    font-size: 20px;
  }

  .week-strip {
    gap: 4px;
  }

  .day-button {
    min-height: 64px;
    padding: 6px 2px 10px;
    border-radius: 10px;
    gap: 4px;
  }

  .day-label {
    font-size: 8px;
  }

  .day-button strong {
    font-size: 16px;
  }

  .session-time {
    min-width: 46px;
    padding-right: 9px;
  }

  .session-subject-mark {
    width: 36px;
    height: 36px;
  }

  .session-copy h3 {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .session-arrow {
    display: none;
  }
}
</style>
