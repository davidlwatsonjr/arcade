import { useState } from 'react';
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
  return <section aria-label="Practice scenario">
    <p>{exercise.situation}</p>
    {exercise.visual&&<PositionVisual visual={exercise.visual}/>}
    <div className="learning-choices">
      {exercise.choices.map((answer, i) => <button key={answer} type="button" aria-pressed={choice===i}
        onClick={()=>{setChoice(i);if(i===exercise.correct)onSuccess?.()}}>{answer}</button>)}
    </div>
    {choice!==null&&<p className="learning-feedback" role="status">{correct?'Correct! ':'Not quite. Try another choice. '}{correct&&exercise.explanation}</p>}
    {choice!==null&&<button type="button" onClick={()=>setChoice(null)}>Reset exercise</button>}
  </section>;
}

export function LessonPanel({ slug, solo, pending=false }: { slug: string; solo: boolean; pending?:boolean }) {
  const [enabled, setEnabled] = useLearningMode(slug);
  const [view, setView] = useState<'tutorial'|'practice'|'strategy'|null>(null);
  const [step, setStep] = useState(0);
  const [passed, setPassed] = useState(false);
  const lesson = lessons[slug];
  if (!lesson) return null;
  const select = (next: typeof view) => {setView(next===view?null:next);setStep(0);setPassed(false)};
  return <section className="learning-help" aria-label="Learn this game">
    {solo&&<label><input type="checkbox" checked={enabled} disabled={pending} title={pending?"Checking account settings…":undefined} onChange={e=>setEnabled(e.target.checked)}/> Learning mode during solo play</label>}
    <p>Learn at your own pace. Tutorials and practice do not affect your game or statistics.</p>
    <nav aria-label="Learning activities">
      {(['tutorial','practice','strategy'] as const).map((item,i)=><button type="button" key={item}
        aria-pressed={view===item} onClick={()=>select(item)}>{['Guided tutorial','Practice scenario','Strategy'][i]}</button>)}
    </nav>
    {view==='tutorial'&&<section aria-label="Guided tutorial">
      <h4>Step {step+1} of 3</h4>
      {step<2?<p>{lesson.steps[step]}</p>:<Practice exercise={lesson.exercise} onSuccess={()=>setPassed(true)}/>}
      {step===2&&passed&&<p role="status">Tutorial complete! Try learning mode in a regular solo game.</p>}
      <div className="learning-nav">
        {step>0&&<button type="button" onClick={()=>{setStep(s=>s-1);setPassed(false)}}>Previous</button>}
        {step<2&&<button type="button" onClick={()=>setStep(s=>s+1)}>Next</button>}
        {step===2&&<button type="button" onClick={()=>{setStep(0);setPassed(false)}}>Restart tutorial</button>}
      </div>
    </section>}
    {view==='practice'&&<Practice exercise={practiceScenarios[slug]}/>}
    {view==='strategy'&&<section aria-label="Strategy lesson"><p>{lesson.strategy}</p></section>}
  </section>;
}
