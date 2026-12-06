import { getSupabase } from '@/lib/supabase.js';
import { subjectColors } from '@/data/subjects.js';
import { normalizeSubjectIconName } from '@/lib/icons.js';

export async function loadStudySessions(start, end) {
  const { data, error } = await getSupabase()
    .from('sessoes_estudos')
    .select('id,data_inicio,data_fim,duracao,status,topicos!inner(id,titulo,materias!inner(id,nome,icone,cor))')
    .gte('data_inicio', start.toISOString())
    .lt('data_inicio', end.toISOString())
    .order('data_inicio');
  if (error) throw error;

  return (data ?? []).map((session, index) => {
    const recordedSeconds = Math.max(0, Number(session.duracao) || 0) * 60;
    const segmentStart = Date.parse(session.data_inicio);
    const activeSeconds = session.status === 'em_andamento'
      && Number.isFinite(segmentStart)
      ? Math.max(0, Math.floor((Date.now() - segmentStart) / 1000))
      : 0;

    return {
      id: session.id,
      startedAt: new Date(session.data_inicio),
      endedAt: session.data_fim ? new Date(session.data_fim) : null,
      minutes: Math.floor((recordedSeconds + activeSeconds) / 60),
      status: session.status,
      topicId: session.topicos.id,
      topic: session.topicos.titulo,
      subject: {
        id: session.topicos.materias.id,
        name: session.topicos.materias.nome,
        icon: normalizeSubjectIconName(session.topicos.materias.icone),
        color: session.topicos.materias.cor || subjectColors[index % subjectColors.length],
      },
    };
  });
}
