import { replaceModalRoute } from './modal-history.js';
import {useLobbyCatalog} from './lobby/useLobbyCatalog';
import {useMatchDirectory} from './multiplayer/useMatchDirectory';
import { ReleaseVersion, UpdateNotice } from './Release';
import { Navigation, NavigationIcon, ProfileIcon, SyncIndicator, type Panel } from './components/ArcadeNavigation';
import { Statistics } from './stats/Statistics';
import { usePlayTime } from './stats/usePlayTime';
import { LearningContext, useLearningMode } from './learning/Learning';
import {UnreadDot} from './components/UnreadDot';
import {multiplayerGames} from './multiplayer/games';
import {UnsupportedMatch,linksToMatch} from './multiplayer/UnsupportedMatch';
import { SaveBlocked, SaveAccountPending, SaveProfilePending, accountKey } from './cloud/local';
import {SoloMenu} from './components/GameFeedback';
import {GameMenu, PendingMatchActions} from './components/GameMenu';
import {createPortal} from 'react-dom';
import type { LiveStatus } from './cloud/live';
import { Hangman, RockPaperScissors } from './games/hidden-rounds/Games';
import { useBrowserPush } from './multiplayer/useBrowserPush';
import type { User } from 'firebase/auth';
import { SaveAccount } from './cloud/local';
import { setProfileAccount, writeProfileSetting, profileKey } from './cloud/profile';
import './pwa';
import React, { useEffect, useState } from 'react';
import catalog from './game-catalog.json';
import { Modal } from './components/Modal';
import { GameHelp } from './components/GameHelp';
import { cloudSavesEnabled, emailLinkEnabled, matchApiUrl } from './cloud/config';
import { Lobby } from './lobby/Lobby';
import {MatchHistory} from './multiplayer/MatchHistory';
import {CreateMatchDialog,chooseFriend} from './multiplayer/CreateMatchDialog';
import {FriendsPanel} from './friends/FriendsPanel';
import {useFriends} from './friends/useFriends';
import {actionable} from './friends/client';
import {friendsHash} from './multiplayer/pushNotification';
import {InvitationDialog} from './multiplayer/Invitation';
import {hasMatchIdentity,type Match} from './multiplayer/client';
import { ArcadeScreensaver } from './components/ArcadeScreensaver';
import { recordGameLaunch, statsKey, type PlayCounts } from './lobby/playStats';
import { GameTile } from './lobby/GameTile';
import { GameSettings, GameSetupHost } from './settings/GameSettings';
import { createRoot } from 'react-dom/client';
import { TicTacToe } from './games/tic-tac-toe/TicTacToe';
import { SpadesGame } from './games/spades/SpadesGame';
import { ConnectFour } from './games/connect-four/ConnectFour';
import { Checkers } from './games/checkers/Checkers';
import { Dominoes } from './games/dominoes/Dominoes';
import { Solitaire } from './games/solitaire/Solitaire';
import { Hearts } from './games/hearts/Hearts';
import { ChessGame } from './games/chess/ChessGame';
import { Blackjack } from './games/blackjack/Blackjack';
import { GoFish } from './games/go-fish/GoFish';
import { Yahtzee } from './games/yahtzee/Yahtzee';
import { Tonk } from './games/tonk/Tonk';
import { Backgammon } from './games/backgammon/Backgammon';
import { ChineseCheckers } from './games/chinese-checkers/ChineseCheckers';
import { Uno } from './games/uno/Uno';
import { Reversi } from './games/reversi/Reversi';
import { GinRummy } from './games/gin-rummy/GinRummy';
import { Euchre } from './games/euchre/Euchre';
import { Cribbage } from './games/cribbage/Cribbage';
import { Battleship } from './games/battleship/Battleship';
import { Mancala } from './games/mancala/Mancala';
import { Farkle } from './games/farkle/Farkle';
import { Sudoku } from './games/sudoku/Sudoku';
import { SumLogic } from './games/sum-logic/SumLogic';
import { Wordle } from './games/wordle/Wordle';
import { Spider } from './games/spider/Spider';
import { FreeCell } from './games/freecell/FreeCell';
import { UltimateTicTacToe } from './games/ultimate-tic-tac-toe/UltimateTicTacToe';
import { Snake } from './games/snake/Snake';
import './style.css';
import { useBoardKeyboard } from './accessibility/useBoardKeyboard';
import { AccessibilitySettings, useAccessibility } from './accessibility/Settings';
import {LobbyOrderSettings} from './lobby/LobbyOrderSettings';
import './accessibility/global.css';
import './style-accessibility.css';
import './style-spades.css';
import './style-games.css';
import './style-new-games.css';
import './style-classics.css';
import './style-card-drag.css';
import './style-play-first.css';
import './lobby/ambient.css';
import './lobby/related.css';
import './settings/style.css';
import './style-header.css';
import './style-viewport-play.css';

import { Memory } from './games/memory/Memory';
const LazyWordTiles = React.lazy(()=>import('./games/word-tiles/WordTiles').then(m=>({default:m.WordTiles})));
function WordTiles(){return <React.Suspense fallback={<p role="status">Opening game…</p>}><LazyWordTiles /></React.Suspense>;}
const components = {
  'Word Tiles': WordTiles,
  Memory,
  'Tic-Tac-Toe': TicTacToe,
  'Spades': SpadesGame,
  'Dominoes': Dominoes,
  'Solitaire': Solitaire,
  'Hearts': Hearts,
  'Checkers': Checkers,
  'Chess': ChessGame,
  'Connect Four': ConnectFour,
  'Blackjack': Blackjack,
  'Go Fish': GoFish,
  'Yahtzee': Yahtzee,
  'Tonk': Tonk,
  'Backgammon': Backgammon,
  'Chinese Checkers': ChineseCheckers,
  'Uno': Uno,
  'Reversi': Reversi,
  'Hangman': Hangman,
  'Rock, Paper, Scissors': RockPaperScissors,
  'Gin Rummy': GinRummy,
  'Euchre': Euchre,
  'Cribbage': Cribbage,
  'Battleship': Battleship,
  'Mancala': Mancala,
  'Farkle': Farkle,
  'Sudoku': Sudoku,
  'Sum Logic': SumLogic,
  'Wordle': Wordle,
  'Spider Solitaire': Spider,
  'FreeCell Solitaire': FreeCell,
  'Ultimate Tic-Tac-Toe': UltimateTicTacToe,
  'Snake': Snake,
} satisfies Record<string, React.ComponentType<{ onBack: () => void }>>;

type PlayableGameName = keyof typeof components;
const games = catalog;
const route = window.location.pathname.replace(/\/index\.html$/, '/').replace(/\/+$/, '');
const activeGame = games.find(g => route === '/games/' + g.slug);
const home = () => window.location.assign('/');

const AccountPanel = cloudSavesEnabled ? React.lazy(() => import('./cloud/AccountPanel')) : null;

const AutoSave = cloudSavesEnabled ? React.lazy(() => import('./cloud/AutoSave')) : null;

const headerActions = [
  { id: 'help', label: 'How to Play', panelId: 'help-panel' },
  { id: 'settings', label: 'Settings', panelId: 'access-panel' },
  { id: 'account', label: 'Sign In', panelId: 'account-panel' },
] as const;

function subscribeConnectivity(update: () => void) {
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  return () => {
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  };
}

const Pilot = matchApiUrl
  ? React.lazy(() => import('./multiplayer/Pilot')) : null;

// Friends needs an account and direct matches; guests keep using invite links.
const friendsEnabled = cloudSavesEnabled && Boolean(matchApiUrl);

const supportsMatches = Boolean(activeGame && multiplayerGames.has(activeGame.slug));
if (!activeGame && location.hash.startsWith('#pilot')) {
  location.replace('/games/tic-tac-toe/' + location.hash);
}

const emailCallback = route === '/auth/email-link';
const emailCallbackUrl = emailCallback ? location.href : '';
const EmailLinkPage = emailCallback && emailLinkEnabled ? React.lazy(() => import('./cloud/EmailLinkPage')) : null;
if (emailCallback && (location.search || location.hash)) replaceModalRoute(null, '', location.pathname);

function App() {
  const online = React.useSyncExternalStore(subscribeConnectivity, () => navigator.onLine);
  const [profileChecked,setProfileChecked]=useState<string|null>(null);
  const onProfileChecked=React.useCallback((uid:string)=>setProfileChecked(uid),[]);
  const [user, setUser] = useState<User | null | undefined>(AutoSave ? undefined : null);
  const [settingsHost, setSettingsHost] = useState<HTMLDivElement | null>(null);
  const [soloHost, setSoloHost] = useState<HTMLDivElement | null>(null);
  const [menuHost, setMenuHost] = useState<HTMLDivElement | null>(null);
  const [live, setLive] = useState<LiveStatus>('checking');
  const [inMatch, setInMatch] = useState(()=>Boolean(Pilot&&activeGame&&linksToMatch()));
  const checkingSession = user === undefined;
  const updateAccount = React.useCallback((next: User | null) => {
    try { setProfileAccount(next?.uid ?? null); }
    catch (error) { console.warn('Unable to load Arcade profile settings', error); }
    setProfileChecked(null);
    setLive('checking');
    setUser(next);
  }, []);
  const countedLaunch = React.useRef(false);
  useEffect(() => {
    if (checkingSession || !activeGame || countedLaunch.current) return;
    countedLaunch.current = true;
    const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (entry?.type === 'reload') return;
    const { slug } = activeGame;
    if (user) {
      writeProfileSetting<PlayCounts>(statsKey, counts => ({
        ...counts, [slug]: Math.min(Number.MAX_SAFE_INTEGER, (counts[slug] ?? 0) + 1),
      }), {}, user.uid);
    } else {
      recordGameLaunch(slug, localStorage);
    }
  }, [checkingSession, user]);
  const [failedAvatar, setFailedAvatar] = useState<string>();
  const [savePanel, setSavePanel] = useState<HTMLDivElement | null>(null);
  const [saveAttention, setSaveAttention] = useState(false);
  const account = user?.uid ?? null;
  const profileLoading = Boolean(account && online && profileChecked!==account);
  const profilePending = checkingSession || Boolean(profileLoading && account && !localStorage.getItem(accountKey(account,profileKey)+':cloud'));
  usePlayTime(activeGame?.slug,account,!checkingSession);
  const [learning, setLearning] = useLearningMode(activeGame?.slug ?? "", account);
  const push = useBrowserPush(user ?? null, online, checkingSession);
  const avatar = user?.photoURL;
  const profilePhoto = avatar && avatar !== failedAvatar ? avatar : null;
  const onPhotoError = () => { if (avatar) setFailedAvatar(avatar); };
  const accountLabel = user ? 'Profile' : 'Sign In';
  const [saveVersion, setSaveVersion] = useState(0);
  const restoreGame = React.useCallback(() => setSaveVersion(version => version + 1), []);
  const [access,setAccess]=useAccessibility(account);
  useBoardKeyboard();
  useEffect(()=>{document.documentElement.dataset.activeGame=activeGame?.slug||''},[]);
  const [panel, setPanel] = useState<Panel | null>(
    !activeGame && window.location.hash === '#sign-in' ? 'account' : !activeGame&&matchApiUrl&&['#multiplayer-matches','#my-matches'].includes(location.hash)?'matches':!activeGame&&friendsEnabled&&location.hash===friendsHash?'friends':null,
  );
  const [creatingMatch,setCreatingMatch]=useState<{trigger:string;game?:string;friend?:string}|null>(null);
  const [shareTarget,setShareTarget]=useState<{id:string;account:string|null}>();
  const shareTrigger=React.useRef<HTMLElement|null>(null);
  const catalogState=useLobbyCatalog(games, account, !activeGame || panel==='navigation');
  const matchesAvailable=Boolean(matchApiUrl && online && !checkingSession);
  const accountUnavailable=checkingSession || !online && !user;
  const headerAccountLabel = !online ? "Offline" : checkingSession ? "Checking sign-in status" : accountLabel;
  const browsingMatches=panel==='navigation'||panel==='matches';
  const sharingMatch=shareTarget?.account===account&&Boolean(shareTarget);
  const directory=useMatchDirectory(user??null, matchesAvailable && ((!activeGame&&hasMatchIdentity(user??null))||browsingMatches||sharingMatch),
    (!activeGame&&(catalogState.sectionOpen['in-progress']??true))||browsingMatches||sharingMatch);
  const friends=useFriends(friendsEnabled?user??null:null, online, panel==='friends'||panel==='navigation'||Boolean(creatingMatch));
  const friendActions=checkingSession?0:actionable(friends.view);
  // An installed app can be reused by a notification that changes only the hash.
  useEffect(()=>{
    if(activeGame||!friendsEnabled)return;
    const open=()=>{if(location.hash===friendsHash){navOrigin.current=true;profileOrigin.current=false;setPanel('friends');}};
    window.addEventListener('hashchange',open);
    return ()=>window.removeEventListener('hashchange',open);
  },[]);
  function openMatch(game:string,id:string,share=false){
    const target='/games/'+game+'/#match='+encodeURIComponent(id)+(share?'&share=1':'');
    if(activeGame?.slug!==game){location.assign(target);return;}
    if(!share&&panel)closePanel();
    // A same-title fragment navigation alone would not reinitialize Pilot.
    if(location.pathname+location.hash!==target)replaceModalRoute(null,'',target,()=>location.reload());
  }
  const matchUnread=directory.matches?.reduce((n,m)=>n+(m.notifications?.length??0),0)??0;
  function shareInvitation(match:Match,trigger:HTMLElement){
    if(!matchesAvailable)return;
    shareTrigger.current=trigger;
    setPanel(null);
    setShareTarget({id:match.id,account});
  }
  function closeInvitation(){
    setShareTarget(undefined);
    requestAnimationFrame(()=>{
      const trigger=shareTrigger.current;
      (trigger?.isConnected?trigger:document.getElementById('navigation-trigger'))?.focus({preventScroll:true});
    });
  }
  const navOrigin=React.useRef(false);
  // Friends or Statistics was opened from Profile.
  const profileOrigin=React.useRef(false);
  function openFromProfile(next:Panel){profileOrigin.current=true;setPanel(next);}
  const headerRef=React.useRef<HTMLElement>(null);
  React.useLayoutEffect(() => {
    const header=headerRef.current;
    if (!header) return;
    const root=document.documentElement;
    const measure=()=>root.style.setProperty('--arcade-header-height', header.getBoundingClientRect().height+'px');
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(header);
    return () => {observer.disconnect();root.style.removeProperty('--arcade-header-height');};
  }, []);
  function closePanel() {
    if ((panel === 'account' && window.location.hash === '#sign-in') || (panel==='friends'&&location.hash===friendsHash) || (panel==='matches'&&!activeGame&&['#multiplayer-matches','#my-matches'].includes(location.hash))) {
      replaceModalRoute(window.history.state, '', window.location.pathname + window.location.search);
    }
    setPanel(null);
    const trigger=document.getElementById(profileOrigin.current&&(panel==='friends'||panel==='statistics')?'account-trigger':navOrigin.current||panel==='matches'||panel==='friends'?'navigation-trigger':panel + '-trigger');
    (trigger&&!trigger.matches(':disabled')?trigger:document.getElementById('settings-trigger'))?.focus({ preventScroll: true });
    navOrigin.current=false;profileOrigin.current=false;
  }
  const profileLinks = <div className={'account-links'+(friendActions?' account-links-wide':'')}>
    {friendsEnabled&&user&&<button type="button" disabled={!online} title={!online?'Offline — reconnect to see friends':undefined} onClick={()=>openFromProfile('friends')}>{friendActions?'Friends · '+friendActions+' waiting':'Friends'}</button>}
    <button type="button" onClick={()=>openFromProfile('statistics')}>View statistics</button>
  </div>;
  const GameComponent = activeGame ? components[activeGame.name as PlayableGameName] : null;

  return (
    <SaveAccount.Provider value={account}><div className="shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header ref={headerRef}>
        <div className="brand-group"><button id="navigation-trigger" type="button" aria-label="Open navigation" aria-description={!checkingSession&&[matchUnread&&matchUnread+" unread match updates",friendActions&&friendActions+" waiting in Friends"].filter(Boolean).join(', ')||undefined} aria-haspopup="dialog" aria-expanded={panel==='navigation'} onClick={()=>{navOrigin.current=true;setPanel('navigation')}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>{!checkingSession&&matchUnread+friendActions>0&&<UnreadDot className="nav-unread-dot"/>}</button><a className="brand" href="/" aria-label="Arcade — return to game library" title="Return to game library">✦ <span>ARCADE</span></a></div>
        <div className="header-meta">
          {headerActions.map(action => (
            <button key={action.id} type="button" id={action.id + '-trigger'}
              className={action.id === 'account' ? 'access-settings account-slot'+(checkingSession&&online?' account-pending':'') : "access-settings"} aria-haspopup="dialog"
              aria-label={action.id === 'account' ? headerAccountLabel : action.label}
              title={action.id === 'account' ? !online ? 'Offline — reconnect to change account' : headerAccountLabel : action.label}
              aria-busy={action.id==='account' && checkingSession && online || undefined}
              aria-description={action.id === 'account' && online && user ? saveAttention?'Saved games need attention':profileLoading?'Checking account data':undefined : undefined}
              disabled={action.id==='account' && accountUnavailable}
              aria-expanded={panel === action.id}
              aria-controls={panel === action.id ? action.panelId : undefined}
              onClick={() => {navOrigin.current=false;setPanel(action.id)}}>
              {action.id === 'account'
                ? !online ? <NavigationIcon name="offline"/> : checkingSession ? null : <ProfileIcon signedIn={!!user} photo={profilePhoto} onPhotoError={onPhotoError}/>
                : <NavigationIcon name={action.id}/>}
              {!(action.id==='account' && checkingSession && online) && <span className="header-action-label">{action.id === 'account' ? headerAccountLabel : action.label}</span>}
              {action.id==='account' && profileLoading && !saveAttention && <span className="profile-data-spinner account-spinner" role="status" aria-label="Checking account data"/>}
              {action.id === 'account' && online && user && saveAttention && <span className="save-indicator" role="img" aria-label="Saved games need attention" />}
            </button>
          ))}
        </div>
      </header>
      {panel === 'navigation' && <Navigation onClose={closePanel} onPanel={setPanel} online={online} signedIn={!!user} photo={profilePhoto} onPhotoError={onPhotoError}
        catalog={catalogState} showMatches={Boolean(matchApiUrl)} directory={directory} checkingSession={checkingSession} profilePending={profilePending} showFriends={friendsEnabled} friendActions={friendActions} onShare={shareInvitation} />}
      {creatingMatch&&!checkingSession&&<CreateMatchDialog key={account??'guest'} games={games} user={user??null} online={online}
        friends={friends} initialFriend={creatingMatch.friend} initialGame={creatingMatch.game??catalogState.lastMultiplayerGame}
        onInvited={game=>{if(!profilePending)catalogState.setLastMultiplayerGame(game);}} onCreated={match=>{
          if(!profilePending)catalogState.setLastMultiplayerGame(match.game);
          if(activeGame?.slug===match.game)setCreatingMatch(null);
          openMatch(match.game,match.id,true);
        }} onClose={()=>{const {trigger}=creatingMatch;setCreatingMatch(null);document.getElementById(trigger)?.focus({preventScroll:true});}}/>}
      {sharingMatch&&!checkingSession&&<InvitationDialog match={directory.matches?.find(match=>match.id===shareTarget?.id)} user={user??null} online={online} onClose={closeInvitation} onRenewed={directory.update} onRemoved={id=>{directory.remove(id);closeInvitation();}}/>}
      {panel === 'matches' && matchApiUrl && <MatchHistory games={games} key={account??'guest'} user={user??null} directory={directory} checking={checkingSession} online={online} profilePending={profilePending}
        onCreate={()=>{if(!matchesAvailable||profilePending)return;closePanel();setCreatingMatch({trigger:'navigation-trigger',game:supportsMatches?activeGame!.slug:undefined})}} onClose={closePanel} onShare={shareInvitation} onOpen={match=>openMatch(match.game,match.id)}/>}
      {panel === 'friends' && <FriendsPanel key={account??'guest'} games={games} user={user??null} friends={friends} checking={checkingSession} online={online} onClose={closePanel}
        onSignIn={()=>setPanel('account')} onMatch={openMatch}
        onPlay={friend=>{closePanel();setCreatingMatch({trigger:'navigation-trigger',friend,game:supportsMatches?activeGame!.slug:undefined});}}/>}
      {panel === 'statistics' && <Modal id="statistics-panel" title="Statistics" closeLabel="Close statistics" footerLabel="Close" onClose={closePanel}><Statistics games={games} signedIn={!!user} pending={profilePending}/></Modal>}
      {panel === 'help' && (
        <Modal id="help-panel" title="How to Play" closeLabel="Close instructions" footerLabel="Close" onClose={closePanel}>
          <GameHelp games={games} activeGame={activeGame} solo={!inMatch} pending={profilePending} />
        </Modal>
      )}
      {panel === 'settings' && (
        <AccessibilitySettings value={access} onChange={setAccess} onClose={closePanel} pending={profilePending}
          lobby={<LobbyOrderSettings order={catalogState.sectionOrder} onMove={catalogState.moveLobbySection} onReset={catalogState.resetSectionOrder} pending={profilePending}/>}
          notifications={push.available && <section aria-label="Browser notifications">
            <h3>Browser notifications</h3>
            <p>Get match and Friends updates on this browser, even when Arcade is in the background. If they stop arriving, turn this off and on again.</p>
            <button type="button" disabled={checkingSession || push.busy || !online} title={!online?'Offline — reconnect to change notifications':undefined} onClick={push.toggle}>
              {checkingSession?'Checking notifications…':push.enabled ? 'Turn off on this browser' : 'Turn on for this browser'}
            </button>
            {push.message && <p role="status">{push.message}</p>}
          </section> || push.needsInstall && <section aria-label="Browser notifications">
            <h3>Browser notifications</h3>
            <p>To get match updates on iPhone or iPad, add Arcade to your Home Screen: open your browser’s Share menu and choose Add to Home Screen. Then open Arcade from its new icon, sign in if you use an account, and turn on notifications here.</p>
          </section>} />
      )}
      {panel === 'account' && (
        <Modal id="account-panel" title={checkingSession ? "Account" : accountLabel} closeLabel={user ? "Close profile" : "Close sign-in"} footerLabel="Close" onClose={closePanel}>
          <div className="settings-dialog-body" tabIndex={0} role="group" aria-label={(checkingSession?'Account':accountLabel)+' content'}>
            {checkingSession ? <><p role="status">Checking sign-in status…</p>{profileLinks}</> : AccountPanel ? (
              <React.Suspense fallback={<><p role="status">Loading sign-in…</p>{profileLinks}</>}>
                <AccountPanel user={user ?? null} online={online} photo={profilePhoto} onPhotoError={onPhotoError} attention={saveAttention}>{profileLinks}</AccountPanel>
              </React.Suspense>
            ) : <><p>Google sign-in is currently unavailable. You can still play and save on this device.</p>{profileLinks}</>}
            <div ref={setSavePanel} />
            <a className="account-privacy-link" href="/privacy/">Privacy Policy</a>
          </div>
        </Modal>
      )}
      {AutoSave && <React.Suspense fallback={null}>
        <AutoSave onLive={setLive} online={online} panel={savePanel} onAttention={setSaveAttention} games={games} activeSlug={activeGame?.slug} onAccount={updateAccount} onRestore={restoreGame} onProfileChecked={onProfileChecked} />
      </React.Suspense>}
      {GameComponent && activeGame ? <><div id="main-content" tabIndex={-1} className="game-content">
        <GameMenu game={activeGame} host={setMenuHost} soloHost={setSoloHost} pending={Boolean(Pilot) && supportsMatches && checkingSession} multiplayer={Boolean(Pilot) && supportsMatches} offline={!online} inMatch={inMatch} settings={<GameSettings slug={activeGame.slug} host={setSettingsHost} disabled={profilePending} learning={learning} setLearning={setLearning}/>}>
        <div className="sync-slot">{user && !inMatch && <SyncIndicator online={online} state={live} />}</div>
        </GameMenu>
        {Pilot && !supportsMatches && <UnsupportedMatch name={activeGame.name} online={online} onMatch={setInMatch}/>}
        {Pilot && supportsMatches && !checkingSession && <React.Suspense fallback={menuHost ? createPortal(<PendingMatchActions offline={!online} match={inMatch}/>,menuHost):null}>
          <Pilot games={games} menuHost={menuHost} key={account ?? 'guest'} user={user ?? null} game={activeGame.slug} onMatch={setInMatch}
            onInviteFriend={friends.view?.friends.length?()=>setCreatingMatch({trigger:'game-menu',friend:chooseFriend,game:activeGame.slug}):undefined} />
        </React.Suspense>}
        <div data-solo-game="" hidden={inMatch} inert={checkingSession} aria-busy={checkingSession||undefined}><React.Fragment key={JSON.stringify([account, saveVersion])}>
        <SaveAccountPending.Provider value={checkingSession}><SaveProfilePending.Provider value={profilePending}><SaveBlocked.Provider value={checkingSession||Boolean(user && online && live === "conflict")}><SoloMenu.Provider value={inMatch ? null : soloHost}><GameSetupHost.Provider value={inMatch ? null : settingsHost}><LearningContext.Provider value={learning && !inMatch}><GameComponent onBack={home} /></LearningContext.Provider></GameSetupHost.Provider></SoloMenu.Provider></SaveBlocked.Provider></SaveProfilePending.Provider></SaveAccountPending.Provider>
      </React.Fragment></div></div><section className="game-about" aria-label={activeGame.name+' related games'}><nav aria-label={games.some(g=>g.category===activeGame.category&&g.slug!==activeGame.slug)?'More '+(activeGame.category==='Cards'?'Card':activeGame.category)+' games':'Other games'}><h2>{games.some(g=>g.category===activeGame.category&&g.slug!==activeGame.slug)?'More '+(activeGame.category==='Cards'?'Card':activeGame.category)+' Games':'Other Games'}</h2><div className="related-grid">{(games.some(g=>g.category===activeGame.category&&g.slug!==activeGame.slug)?games.filter(g=>g.category===activeGame.category&&g.slug!==activeGame.slug):games.filter(g=>g.slug!==activeGame.slug)).slice(0,6).map(g=><GameTile key={g.slug} game={g} index={games.indexOf(g)}/>)}</div></nav></section></> : (
        <main id="main-content" tabIndex={-1}>
          <section className="hero">
            <h1>Pick a game. <em>Make your move.</em></h1>
            <p>Classic favorites, computer opponents, and friendly competition.</p>
          </section>
          <Lobby catalog={catalogState} checkingSession={profilePending} playFriend={matchApiUrl&&<button id="play-friend-trigger" type="button" className="play lobby-play-friend"
            aria-haspopup="dialog" aria-expanded={Boolean(creatingMatch)} disabled={!matchesAvailable||profilePending}
            title={!online?'Offline — reconnect to play multiplayer':profilePending?'Checking account settings…':undefined} onClick={()=>setCreatingMatch({trigger:'play-friend-trigger'})}><NavigationIcon name="players"/>Play a friend</button>} matches={directory.matches} online={online} onShare={shareInvitation}/>
        </main>
      )}
      {access.screensaver && <ArcadeScreensaver game={activeGame?.slug} />}
      <footer className="app-footer portfolio-footer">
        <span className="footer-identity">Arcade · <ReleaseVersion /></span>
        <a href="/privacy/">Privacy Policy</a>
        <a href="https://davidlwatsonjr.com/" rel="noopener noreferrer">David Watson</a>
      </footer>
      <UpdateNotice />
    </div></SaveAccount.Provider>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {emailCallback ? EmailLinkPage ? (
      <React.Suspense fallback={<main className="shell"><p role="status">Opening sign-in…</p></main>}>
        <EmailLinkPage url={emailCallbackUrl} />
      </React.Suspense>
    ) : <main className="shell"><h1>Email link sign-in is unavailable</h1><p><a href="/#sign-in">Back to Arcade</a></p></main>
      : <App />}
  </React.StrictMode>,
);
