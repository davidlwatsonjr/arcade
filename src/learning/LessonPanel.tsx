import { useRef, useState } from 'react';
import { lessons, practiceScenarios, type Exercise } from './lessons';
import { useLearningMode } from './Learning';

function PositionVisual({visual}: {visual: NonNullable<Exercise['visual']>}) {
  if(visual.type==='grid')return <div className="learning-grid" role="img" aria-label={visual.cells.map((c,i)=>'Cell '+(i+1)+': '+(c||'empty')).join(', ')}>
    {visual.cells.map((c,i)=><span key={i} data-mark={c}>{c||'·'}</span>)}
  </div>;
  return <div className="learning-position">
    <strong>{visual.type==='cards'?visual.lead:visual.caption}</strong>
    <div className={visual.type==='cards'?'learning-cards':'learning-points'}>
      {(visual.type==='cards'?visual.cards:visual.points).map(c=><span key={c} data-red={c.includes('♥')||c.includes('♦')}>{c}</span>)}
    </div>
  </div>;
}

function Practice({ exercise, onSuccess }: { exercise: Exercise; onSuccess?: () => void }) {
  const [choice, setChoice] = useState<number | null>(null);
  const correct = choice === exercise.correct;
  const firstChoice = useRef<HTMLButtonElement>(null);
  return <section className="learning-exercise" aria-label="Practice scenario">
    <p>{exercise.situation}</p>
    {exercise.visual&&<PositionVisual visual={exercise.visual}/>}
    <div className="learning-choices">
      {exercise.choices.map((answer, i) => <button key={answer} ref={i===0?firstChoice:undefined} type="button" aria-pressed={choice===i} data-result={choice===i?(correct?'correct':'retry'):undefined}
        onClick={()=>{setChoice(i);if(i===exercise.correct)onSuccess?.()}}><span>{answer}</span>{choice===i&&<span aria-hidden="true">{correct?'✓':'↻'}</span>}</button>)}
    </div>
    {choice!==null&&<p className="learning-feedback" data-result={correct?'correct':'retry'} role="status">{correct?'Correct! ':'Not quite. Try another choice. '}{correct&&exercise.explanation}</p>}
    {choice!==null&&<button className="learning-secondary" type="button" onClick={()=>{setChoice(null);firstChoice.current?.focus()}}>Reset exercise</button>}
  </section>;
}

const activities = [
  { id: 'tutorial', label: 'Guided tutorial', icon: '▤', detail: '3 steps' },
  { id: 'practice', label: 'Practice scenario', icon: '◎', detail: 'Try a move' },
  { id: 'strategy', label: 'Strategy', icon: '✦', detail: 'Play smarter' },
] as const;

export function LessonPanel({ slug, solo, pending=false }: { slug: string; solo: boolean; pending?:boolean }) {
  const [enabled, setEnabled] = useLearningMode(slug);
  const [view, setView] = useState<typeof activities[number]['id']|null>(null);
  const [step, setStep] = useState(0);
  const [passed, setPassed] = useState(false);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const lesson = lessons[slug];
  if (!lesson) return null;
  const select = (next: typeof view) => {setView(next===view?null:next);setStep(0);setPassed(false)};
  const moveStep = (next: number) => {setStep(next);setPassed(false);stepHeading.current?.focus()};
  return <section className="learning-help" aria-label="Learn this game">
    <h4>Learn this game</h4>
    <p className="learning-note">Tutorials and practice do not affect your game or statistics.</p>
    <nav aria-label="Learning activities">
      {activities.map(item=><button type="button" key={item.id}
        aria-label={item.label} aria-description={item.detail} aria-pressed={view===item.id} aria-controls={view===item.id?'learning-activity':undefined} onClick={()=>select(item.id)}>
        <span className="learning-activity-icon" aria-hidden="true">{item.icon}</span>
        <span className="learning-activity-label">{item.label}</span>
        <span className="learning-activity-detail">{item.detail}</span>
      </button>)}
    </nav>
    {view&&<div id="learning-activity" className="learning-activity">
      {view==='tutorial'&&<section aria-label="Guided tutorial">
        <div className="learning-step-header">
          <h5 tabIndex={-1} ref={stepHeading}>Step {step+1} of 3</h5>
          <div className="learning-progress" aria-hidden="true">{[0,1,2].map(i=><span key={i} data-reached={i<=step}/>)}</div>
        </div>
        {step<2?<p>{lesson.steps[step]}</p>:<Practice exercise={lesson.exercise} onSuccess={()=>setPassed(true)}/>}
        {step===2&&passed&&<p className="learning-feedback" data-result="correct" role="status">Tutorial complete! Try learning mode in a regular solo game.</p>}
        <div className="learning-nav">
          {step>0&&<button type="button" onClick={()=>moveStep(step-1)}>Previous</button>}
          {step<2&&<button className="learning-primary" type="button" onClick={()=>moveStep(step+1)}>Next</button>}
          {step===2&&<button type="button" onClick={()=>moveStep(0)}>Restart tutorial</button>}
        </div>
      </section>}
      {view==='practice'&&<Practice exercise={practiceScenarios[slug]}/>}
      {view==='strategy'&&<section aria-label="Strategy lesson"><h5>Strategy</h5><p>{lesson.strategy}</p></section>}
    </div>}
    {solo&&<label className="learning-mode"><input type="checkbox" checked={enabled} disabled={pending} title={pending?"Checking account settings…":undefined} onChange={e=>setEnabled(e.target.checked)}/><span>Learning mode during solo play</span></label>}
  </section>;
}
