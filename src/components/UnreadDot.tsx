import './navigation.css';

/** One marker for unread match updates everywhere. Pair it with text or a description for screen readers. */
export function UnreadDot({className=''}:{className?:string}){
  return <span className={('unread-dot '+className).trim()} aria-hidden="true"/>;
}
