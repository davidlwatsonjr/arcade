import {CustomSelect} from './CustomSelect';
import {defaultSort, sortLabels, type GameSort, type SortCriterion} from '../stats/gameSort';
import './game-sort.css';

const catalogCriteria: readonly SortCriterion[] = ['name', 'category', 'launches', 'time'];
const statisticsCriteria: readonly SortCriterion[] = ['name', 'launches', 'time'];

export function GameSortControls({sort,onChange,disabled=false,statistics=false}:{
  sort: GameSort; onChange: (sort: GameSort) => void; disabled?: boolean; statistics?: boolean;
}) {
  const numeric = sort.criterion === 'launches' || sort.criterion === 'time';
  return <div className="game-sort-controls" role="group" aria-label={statistics?'Sort statistics':'Sort All Games'}>
    <CustomSelect label={statistics?'Sort by':'Sort All Games by'} value={sort.criterion} disabled={disabled}
      options={(statistics?statisticsCriteria:catalogCriteria).map(value=>({value,label:sortLabels[value]}))}
      onChange={value=>{if(value!==sort.criterion)onChange(defaultSort(value as SortCriterion))}}/>
    <CustomSelect label="Order" value={sort.direction} disabled={disabled} className="game-sort-direction"
      options={[{value:'asc',label:numeric?'Low to high':'A–Z'},{value:'desc',label:numeric?'High to low':'Z–A'}]}
      onChange={value=>onChange({...sort,direction:value==='asc'?'asc':'desc'})}/>
  </div>;
}
