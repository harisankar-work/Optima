import {useMemo,useState} from 'react'
import {ArrowRight,BookOpen,CheckCircle2,Lightbulb,Target} from 'lucide-react'
import {product} from '../core/examples'
import {solveLP} from '../core/lp'
import type {LP} from '../core/models'

const topics=[
 {title:'Linear programming',definition:'A linear program chooses nonnegative decision quantities to optimize a linear objective under linear constraints.',formula:'Optimize z = cᵀx subject to Ax ≤ b and x ≥ 0.',example:'A factory allocates machine hours and assembly hours between two products. An objective coefficient describes profit per unit.',pitfall:'Keep time, quantity, and money units consistent. A fractional decision is valid only when the activity is divisible.'},
 {title:'Simplex pivots',definition:'Each pivot changes one basic variable while preserving the equations of the model.',formula:'Ratio = current RHS ÷ positive entering-column coefficient.',example:'Among eligible rows, the smallest nonnegative ratio identifies the first limiting resource. Normalize the pivot row, then clear its column in the other rows.',pitfall:'Skip zero and negative entering-column entries. Bland’s rule breaks ties by the lowest-index basic variable.'},
 {title:'Artificial variables and Big M',definition:'A temporary artificial variable supplies an initial basis for an equality or lower-bound row.',formula:'Phase I maximizes −Σaᵢ. Symbolic Big M maximizes z − MΣaᵢ.',example:'A procurement model requires total quantity to equal a fixed demand. Phase I removes artificial volume before Phase II optimizes cost.',pitfall:'A positive artificial value at the feasibility optimum proves infeasibility. Avoid replacing M with an arbitrary large number.'},
 {title:'Transportation and opportunity cost',definition:'A transportation model assigns shipment quantities to permitted lanes.',formula:'MODI reduced cost = cᵢⱼ − uᵢ − vⱼ.',example:'A depot allocation can be improved by adding a lane and shifting shipments around an alternating cycle that preserves each total.',pitfall:'A zero-cost dummy source represents unmet demand. Check dummy flows before treating a plan as operationally feasible.'},
 {title:'Assignment and matching',definition:'Assignment chooses at most one task per person and one person per task in the original rectangular table.',formula:'Minimize Σcᵢⱼxᵢⱼ with xᵢⱼ ∈ {0, 1}.',example:'The Hungarian method adjusts row and column potentials and augments the matching through tight edges.',pitfall:'A rectangular model creates dummy matches. Prohibited pairings are excluded completely.'},
 {title:'RHS sensitivity',definition:'An optimal basis can remain optimal while one constraint bound changes within a computed interval.',formula:'New objective = old objective + shadow price × RHS change.',example:'A one-hour capacity increase can improve modeled profit within the allowable interval. Re-solve to evaluate changes beyond the interval or multiple changes together.',pitfall:'Shadow prices can change across alternate or degenerate bases. A scenario re-solve can change the optimal basis.'},
]
export function Learn({onStart,onPractice}:{onStart:()=>void;onPractice:()=>void}){
 return <><div className="welcome"><h1>Learn optimization</h1><p>Build from model formulation to solution verification and interpretation.</p></div><div className="module-grid learning-grid">{topics.map(t=><article className="module-card" key={t.title}><span className="module-icon purple"><BookOpen size={19}/></span><h3>{t.title}</h3><p>{t.definition}</p><p className="equation">{t.formula}</p><h4>Business example</h4><p>{t.example}</p><h4>Common mistake</h4><p>{t.pitfall}</p></article>)}</div><div className="actions learning-actions"><button className="button primary" onClick={onStart}>Open worked example <ArrowRight size={16}/></button><button className="button" onClick={onPractice}>Practice pivots</button></div></>
}

function readProgress(){try{return Number(localStorage.getItem('optima-practice-score')??0)||0}catch{return 0}}
export function Practice(){
 const [seed,setSeed]=useState(0)
 const [exam,setExam]=useState(false)
 const [hint,setHint]=useState(false)
 const [enter,setEnter]=useState('')
 const [leave,setLeave]=useState('')
 const [pivot,setPivot]=useState('')
 const [feedback,setFeedback]=useState('')
 const [total,setTotal]=useState(readProgress)
 const [graded,setGraded]=useState(false)
 const question=useMemo(()=>{
  const factor=seed%7
  const m:LP={...product,objective:[40+factor,30],rows:[{...product.rows[0],a:[2+factor,1],b:40+factor},{...product.rows[1],a:[1,2],b:50+factor}]}
  if(seed%2)m.objective=[0,30+factor]
  if(seed%3===2)m.rows[1].b=10+factor
  const solution=solveLP(m,{method:'simplex',limit:100,seconds:5})
  const trace=solution.steps.find(s=>s.pivot)!
  return {m,trace,expected:[trace.headers![trace.pivot![1]],trace.rows![trace.pivot![0]],trace.table![trace.pivot![0]][trace.pivot![1]]] as const}
 },[seed])
 function grade(){
  if(enter===question.expected[0]&&leave===question.expected[1]&&Number(pivot)===question.expected[2]){
   setFeedback('Correct. The selected pivot preserves feasibility and improves the objective.')
   if(!graded){setTotal(total+1);setGraded(true);try{localStorage.setItem('optima-practice-score',String(total+1))}catch{/* Progress remains available for this session. */}}
  }else setFeedback('Try again. Check the entering rule, the eligible ratios, and their intersection in the tableau.')
 }
 return <div className={exam?'practice-exam':''}><div className="welcome split"><div><h1>Practice simplex</h1><p>Choose the first pivot using the initial tableau.</p></div><button className="button" type="button" onClick={()=>{setExam(!exam);setHint(false)}}>{exam?'Exit exam mode':'Exam mode'}</button></div><section className="bottom-panel practice-card"><div className="section-head"><h2><Target size={19}/> Pivot exercise {seed+1}</h2><span className="tag teal"><CheckCircle2 size={14}/> {total} completed</span></div><p>Maximize the objective for this illustrative product mix. Use the first eligible entering variable and the minimum nonnegative ratio.</p><div className="table-scroll" tabIndex={0} role="region" aria-label="Practice tableau"><table><thead><tr><th scope="col">Basis</th>{question.trace.headers?.map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{question.trace.rows?.map((r,i)=><tr key={r}><th scope="row">{r}</th>{question.trace.table?.[i].map((v,j)=><td key={j}>{Number(v.toPrecision(4))}</td>)}</tr>)}</tbody></table></div><div className="form-row"><label>Entering variable<select value={enter} onChange={e=>setEnter(e.target.value)}><option value="">Select</option>{question.m.variables.map(v=><option key={v}>{v}</option>)}</select></label><label>Leaving variable<select value={leave} onChange={e=>setLeave(e.target.value)}><option value="">Select</option>{question.trace.rows?.slice(0,-1).map(v=><option key={v}>{v}</option>)}</select></label><label>Pivot value<input type="number" value={pivot} onChange={e=>setPivot(e.target.value)}/></label></div><div className="actions"><button className="button primary" disabled={!enter||!leave||!pivot} onClick={grade}>Check answer</button>{!exam&&<button className="button" onClick={()=>setHint(!hint)}><Lightbulb size={16}/> {hint?'Hide hint':'Show hint'}</button>}<button className="button" onClick={()=>{setSeed(seed+1);setEnter('');setLeave('');setPivot('');setHint(false);setFeedback('');setGraded(false)}}>Next exercise <ArrowRight size={15}/></button></div>{hint&&!exam&&<p className="callout">Scan Cj − Zj from left to right for the first positive entry. Divide each RHS by its positive coefficient in that column.</p>}{feedback&&<p className="callout" role="status">{feedback}</p>}</section></div>
}
