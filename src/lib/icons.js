import {
  Atom,
  Binary,
  BookOpen,
  Brain,
  Calculator,
  CircuitBoard,
  Cloud,
  Code2,
  Cpu,
  Database,
  Dna,
  FlaskConical,
  GitBranch,
  Globe,
  GraduationCap,
  Landmark,
  Languages,
  Leaf,
  Map,
  Microscope,
  Music,
  Network,
  Palette,
  PenLine,
  Pi,
  ScrollText,
  Server,
  ShieldCheck,
  Sigma,
  Terminal,
} from '@lucide/vue';

export const subjectIconRegistry = Object.freeze({
  Atom,
  Binary,
  BookOpen,
  Brain,
  Calculator,
  CircuitBoard,
  Cloud,
  Code2,
  Cpu,
  Database,
  Dna,
  FlaskConical,
  GitBranch,
  Globe,
  GraduationCap,
  Landmark,
  Languages,
  Leaf,
  Map,
  Microscope,
  Music,
  Network,
  Palette,
  PenLine,
  Pi,
  ScrollText,
  Server,
  ShieldCheck,
  Sigma,
  Terminal,
});

export const defaultSubjectIconName = 'BookOpen';

export const subjectIconOptions = [
  { name: 'Atom', label: 'Átomo' },
  { name: 'Binary', label: 'Algoritmos' },
  { name: 'BookOpen', label: 'Livro' },
  { name: 'Brain', label: 'Cérebro' },
  { name: 'Calculator', label: 'Cálculo' },
  { name: 'CircuitBoard', label: 'Arquitetura' },
  { name: 'Cloud', label: 'Nuvem' },
  { name: 'Code2', label: 'Código' },
  { name: 'Cpu', label: 'Hardware' },
  { name: 'Database', label: 'Banco Dados' },
  { name: 'Dna', label: 'DNA' },
  { name: 'FlaskConical', label: 'Química' },
  { name: 'GitBranch', label: 'Eng. Software' },
  { name: 'Globe', label: 'Globo' },
  { name: 'GraduationCap', label: 'Formatura' },
  { name: 'Landmark', label: 'História' },
  { name: 'Languages', label: 'Idiomas' },
  { name: 'Leaf', label: 'Natureza' },
  { name: 'Map', label: 'Mapa' },
  { name: 'Microscope', label: 'Microscópio' },
  { name: 'Music', label: 'Música' },
  { name: 'Network', label: 'Redes' },
  { name: 'Palette', label: 'Arte' },
  { name: 'PenLine', label: 'Escrita' },
  { name: 'Pi', label: 'Pi' },
  { name: 'ScrollText', label: 'Texto' },
  { name: 'Server', label: 'Infraestrutura' },
  { name: 'ShieldCheck', label: 'Segurança' },
  { name: 'Sigma', label: 'Sigma' },
  { name: 'Terminal', label: 'Sist. Oper.' },
];

export function isSubjectIconName(name) {
  return Object.prototype.hasOwnProperty.call(subjectIconRegistry, name);
}

export function getSubjectIcon(name) {
  return isSubjectIconName(name)
    ? subjectIconRegistry[name]
    : subjectIconRegistry[defaultSubjectIconName];
}

export function normalizeSubjectIconName(name) {
  return isSubjectIconName(name) ? name : defaultSubjectIconName;
}