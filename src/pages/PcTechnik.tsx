import { useState } from 'react';
import { ArrowRight, Check, Cpu, Keyboard, Lightbulb, Monitor, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import { HubIcon } from '../components/HubIcon';
import { PcIllustration } from '../components/PcTechnik/PcIllustration';
import { PC_CATEGORIES, PC_ITEMS, PC_QUIZ, type PcItem } from '../data/pcTechnik';

const HERO_GRADIENT = 'linear-gradient(135deg, #3F34C4 0%, #6D5DF0 55%, #F2A9BE 130%)';

const EVA_STEPS = [
  {
    icon: Keyboard,
    title: 'Eingabe',
    text: 'Du drückst eine Taste oder klickst mit der Maus.',
    color: '#4B8DFF',
  },
  {
    icon: Cpu,
    title: 'Verarbeitung',
    text: 'Der Prozessor überlegt, was passieren soll.',
    color: '#6D5DF0',
  },
  {
    icon: Monitor,
    title: 'Ausgabe',
    text: 'Der Bildschirm zeigt das Ergebnis oder ein Ton erklingt.',
    color: '#4FC3A1',
  },
];

export const PcTechnik = () => {
  const [selected, setSelected] = useState<PcItem | null>(null);
  const [quizIndex, setQuizIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [quizDone, setQuizDone] = useState(false);
  const [quizStarted, setQuizStarted] = useState(false);

  const question = PC_QUIZ[quizIndex];
  const answeredCorrectly = picked !== null && picked === question?.correct;

  const pickAnswer = (idx: number) => {
    if (picked !== null) return;
    setPicked(idx);
    if (idx === question.correct) setScore(s => s + 1);
  };

  const nextQuestion = () => {
    if (quizIndex + 1 >= PC_QUIZ.length) {
      setQuizDone(true);
      return;
    }
    setQuizIndex(i => i + 1);
    setPicked(null);
  };

  const restartQuiz = () => {
    setQuizIndex(0);
    setPicked(null);
    setScore(0);
    setQuizDone(false);
  };

  return (
    <section className="pc-page">
      {/* Hero */}
      <div
        style={{
          background: HERO_GRADIENT,
          borderRadius: 'var(--radius-xl)',
          padding: '1.3rem 1.25rem',
          color: '#FFFFFF',
          boxShadow: '0 12px 28px rgba(63, 52, 196, 0.28)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.85rem',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <span
          style={{
            width: '56px',
            height: '56px',
            borderRadius: '18px',
            background: 'rgba(255,255,255,0.92)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: '0 4px 12px rgba(23,20,58,0.16)',
          }}
        >
          <HubIcon name="it" size={40} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', opacity: 0.85 }}>
            Computer verstehen
          </div>
          <h2 style={{ margin: '0.15rem 0 0', fontSize: 'clamp(1.3rem, 4.6vw, 1.7rem)', fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            PC-Technik
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', fontWeight: 600, opacity: 0.9 }}>
            Wie ein Computer aufgebaut ist und funktioniert – einfach erklärt.
          </p>
        </div>
      </div>

      {/* So funktioniert ein Computer: EVA */}
      <div className="glass-panel" style={{ padding: '1rem 1.05rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Lightbulb size={18} color="#FF9F2D" />
          <h3 style={{ margin: 0, fontSize: 'var(--font-base)', fontWeight: 800 }}>So funktioniert ein Computer</h3>
        </div>
        <div className="pc-eva">
          {EVA_STEPS.map((step, i) => (
            <div key={step.title} className="pc-eva-step">
              <span
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '14px',
                  background: `${step.color}22`,
                  color: step.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <step.icon size={20} />
              </span>
              <div style={{ fontSize: 'var(--font-sm)', fontWeight: 800 }}>{step.title}</div>
              <div style={{ fontSize: 'var(--font-xs)', color: 'var(--color-text-muted)', fontWeight: 600, lineHeight: 1.35 }}>
                {step.text}
              </div>
              {i < EVA_STEPS.length - 1 && (
                <ArrowRight className="pc-eva-arrow" size={18} color="#8A86A8" />
              )}
            </div>
          ))}
        </div>
        <p style={{ margin: 0, fontSize: 'var(--font-xs)', color: 'var(--color-text-muted)', fontWeight: 600, lineHeight: 1.45 }}>
          Moderne Computer kennen außerdem <strong>0 und 1</strong>. Alles, was du siehst oder hörst, ist am Ende nur eine
          riesige Reihe von Nullen und Einsen – denn ein Computer kennt nur zwei Zustände: Strom an oder Strom aus.
          In den Computerteilen unten stecken auch immer wieder besondere Wörter, die du hier findest – tippe auf ein Bild!
        </p>
      </div>

      {/* Kategorien mit Bauteilen */}
      {PC_CATEGORIES.map(cat => {
        const items = PC_ITEMS.filter(item => item.category === cat.id);
        return (
          <div key={cat.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginTop: '0.25rem' }}>
              <span style={{ fontSize: '1.35rem' }} aria-hidden="true">{cat.emoji}</span>
              <div style={{ minWidth: 0 }}>
                <h3 style={{ margin: 0, fontSize: 'var(--font-lg)', fontWeight: 800, color: 'var(--color-text)' }}>{cat.title}</h3>
                <div style={{ fontSize: 'var(--font-xs)', color: 'var(--color-text-muted)', fontWeight: 600 }}>{cat.subtitle}</div>
              </div>
            </div>
            <div className="pc-grid">
              {items.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className="pc-card"
                  onClick={() => setSelected(item)}
                  aria-label={`${item.name} – mehr erfahren`}
                >
                  <span className="pc-card-art" style={{ background: cat.tint }}>
                    <PcIllustration id={item.id} />
                  </span>
                  <span className="pc-card-name">{item.name}</span>
                  <span className="pc-card-nick">{item.nickname}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}

      {/* Quiz */}
      <div className="glass-panel" style={{ padding: '1.05rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Sparkles size={18} color="#6D5DF0" />
          <h3 style={{ margin: 0, fontSize: 'var(--font-base)', fontWeight: 800 }}>Weißt du es? – Das PC-Quiz</h3>
        </div>

        {!quizStarted && !quizDone && (
          <>
            <p style={{ margin: 0, fontSize: 'var(--font-sm)', color: 'var(--color-text-muted)', fontWeight: 600, lineHeight: 1.45 }}>
              {PC_QUIZ.length} Fragen rund um Computer, Netzwerk und Internet. Trau dich – du kannst nichts falsch machen, es gibt Punkte für richtige Antworten!
            </p>
            <button type="button" className="btn btn-primary" style={{ justifyContent: 'center' }} onClick={() => setQuizStarted(true)}>
              Quiz starten
            </button>
          </>
        )}

        {quizStarted && !quizDone && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--font-xs)', fontWeight: 800, color: 'var(--color-text-muted)' }}>
              <span>Frage {quizIndex + 1} von {PC_QUIZ.length}</span>
              <span style={{ color: '#6D5DF0' }}>{score} Punkte</span>
            </div>
            <div style={{ height: '8px', borderRadius: '999px', background: '#ECE8FF', overflow: 'hidden' }}>
              <div style={{ width: `${((quizIndex + (picked !== null ? 1 : 0)) / PC_QUIZ.length) * 100}%`, height: '100%', background: HERO_GRADIENT, transition: 'width 0.25s ease' }} />
            </div>
            <div style={{ fontSize: 'var(--font-base)', fontWeight: 800, lineHeight: 1.3 }}>{question.question}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {question.answers.map((answer, idx) => {
                const isPicked = picked === idx;
                const isCorrect = idx === question.correct;
                let bg = 'var(--color-surface)';
                let border = '1.5px solid var(--color-border)';
                let color = 'var(--color-text)';
                if (picked !== null) {
                  if (isCorrect) {
                    bg = '#E7F8EE';
                    border = '1.5px solid #43C773';
                    color = '#1E7A4B';
                  } else if (isPicked) {
                    bg = '#FDECEC';
                    border = '1.5px solid #F04444';
                    color = '#B3261E';
                  }
                }
                return (
                  <button
                    key={answer}
                    type="button"
                    onClick={() => pickAnswer(idx)}
                    disabled={picked !== null}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '0.55rem', textAlign: 'left',
                      padding: '0.7rem 0.8rem', borderRadius: 'var(--radius-md)', background: bg, border, color,
                      fontFamily: 'inherit', fontSize: 'var(--font-sm)', fontWeight: 700, cursor: picked === null ? 'pointer' : 'default',
                      opacity: picked !== null && !isCorrect && !isPicked ? 0.55 : 1,
                    }}
                  >
                    {picked !== null && isCorrect && <Check size={17} color="#1E7A4B" />}
                    <span>{answer}</span>
                  </button>
                );
              })}
            </div>
            {picked !== null && (
              <div
                style={{
                  display: 'flex', flexDirection: 'column', gap: '0.6rem',
                  padding: '0.75rem 0.85rem', borderRadius: 'var(--radius-md)',
                  background: answeredCorrectly ? '#E7F8EE' : '#FFF3E2',
                }}
              >
                <div style={{ fontSize: 'var(--font-sm)', fontWeight: 800, color: answeredCorrectly ? '#1E7A4B' : '#9A5B00' }}>
                  {answeredCorrectly ? 'Richtig! 🎉' : 'Fast! Schau mal:'}
                </div>
                <div style={{ fontSize: 'var(--font-sm)', fontWeight: 600, lineHeight: 1.4 }}>{question.explanation}</div>
                <button type="button" className="btn btn-primary" style={{ justifyContent: 'center' }} onClick={nextQuestion}>
                  {quizIndex + 1 >= PC_QUIZ.length ? 'Ergebnis ansehen' : 'Nächste Frage'}
                </button>
              </div>
            )}
          </>
        )}

        {quizDone && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 0', textAlign: 'center' }}>
            <Trophy size={42} color="#FFD66B" />
            <div style={{ fontSize: 'var(--font-lg)', fontWeight: 900 }}>
              {score === PC_QUIZ.length ? 'Alles richtig – du bist ein PC-Profi!' : score >= Math.ceil(PC_QUIZ.length / 2) ? 'Super gemacht!' : 'Gut versucht!'}
            </div>
            <div style={{ fontSize: 'var(--font-sm)', color: 'var(--color-text-muted)', fontWeight: 700 }}>
              Du hast <strong style={{ color: '#6D5DF0' }}>{score} von {PC_QUIZ.length}</strong> Fragen richtig beantwortet.
            </div>
            <button type="button" className="btn btn-secondary" style={{ justifyContent: 'center' }} onClick={restartQuiz}>
              <RotateCcw size={16} /> Nochmal spielen
            </button>
          </div>
        )}
      </div>

      {/* Detail-Overlay */}
      {selected && (() => {
        const cat = PC_CATEGORIES.find(c => c.id === selected.category);
        return (
          <div
            className="pc-modal-backdrop"
            onClick={() => setSelected(null)}
            role="dialog"
            aria-modal="true"
            aria-label={selected.name}
          >
            <div className="pc-modal" onClick={e => e.stopPropagation()}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: cat?.accent || 'var(--color-primary)' }}>
                    {cat?.title}
                  </div>
                  <h3 style={{ margin: '0.1rem 0 0', fontSize: 'var(--font-xl)', fontWeight: 900, lineHeight: 1.15 }}>{selected.name}</h3>
                  <div style={{ fontSize: 'var(--font-sm)', fontWeight: 700, color: 'var(--color-text-muted)' }}>{selected.nickname}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Schließen"
                  style={{
                    width: '36px', height: '36px', borderRadius: '50%', border: '1px solid var(--color-border)',
                    background: 'var(--color-surface)', color: 'var(--color-text)', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}
                >
                  <X size={19} />
                </button>
              </div>

              <div className="pc-modal-art" style={{ background: cat?.tint || '#EFEBFF' }}>
                <PcIllustration id={selected.id} />
              </div>

              <p style={{ margin: 0, fontSize: 'var(--font-base)', fontWeight: 600, lineHeight: 1.5 }}>{selected.what}</p>

              {selected.compare && (
                <div style={{ display: 'flex', gap: '0.55rem', padding: '0.7rem 0.8rem', borderRadius: 'var(--radius-md)', background: '#F3F1FF' }}>
                  <Lightbulb size={18} color="#6D5DF0" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontSize: 'var(--font-xs)', fontWeight: 800, color: '#4B3FD0' }}>Stell dir vor:</div>
                    <div style={{ fontSize: 'var(--font-sm)', fontWeight: 600, lineHeight: 1.4 }}>{selected.compare}</div>
                  </div>
                </div>
              )}

              {selected.fact && (
                <div style={{ display: 'flex', gap: '0.55rem', padding: '0.7rem 0.8rem', borderRadius: 'var(--radius-md)', background: '#FFF7E0' }}>
                  <Sparkles size={18} color="#C98A00" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontSize: 'var(--font-xs)', fontWeight: 800, color: '#9A6A00' }}>Wusstest du?</div>
                    <div style={{ fontSize: 'var(--font-sm)', fontWeight: 600, lineHeight: 1.4 }}>{selected.fact}</div>
                  </div>
                </div>
              )}

              <button type="button" className="btn btn-primary" style={{ justifyContent: 'center' }} onClick={() => setSelected(null)}>
                Alles klar!
              </button>
            </div>
          </div>
        );
      })()}
    </section>
  );
};
