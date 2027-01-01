import {answerConfirm,confirmation} from './fixtures/confirm';
import { expect, test } from '@playwright/test';
import { fresh as backgammon } from '../src/games/backgammon/engine';
import { start as battleship } from '../src/games/battleship/engine';
import { fresh as blackjack, deal as blackjackDeal, stand, dealerStep } from '../src/games/blackjack/engine';
import { initial as checkers } from '../src/games/checkers/engine';
import { start as chineseCheckers } from '../src/games/chinese-checkers/engine';
import { initial as connectFour } from '../src/games/connect-four/engine';
import { start as cribbage } from '../src/games/cribbage/engine';
import { deal as dominoes } from '../src/games/dominoes/engine';
import { start as euchre } from '../src/games/euchre/engine';
import { start as farkle } from '../src/games/farkle/engine';
import { fresh as freecell } from '../src/games/freecell/engine';
import { start as gin } from '../src/games/gin-rummy/engine';
import { fresh as goFish } from '../src/games/go-fish/engine';
import { deal as hearts } from '../src/games/hearts/engine';
import { start as mancala } from '../src/games/mancala/engine';
import { fresh as memory } from '../src/games/memory/engine';
import { start as reversi } from '../src/games/reversi/engine';
import { fresh as snake } from '../src/games/snake/engine';
import { fresh as solitaire } from '../src/games/solitaire/engine';
import { startHand, scoreHand } from '../src/games/spades/engine';
import { fresh as spider } from '../src/games/spider/engine';
import { fresh as sudoku } from '../src/games/sudoku/engine';
import { fresh as sumLogic } from '../src/games/sum-logic/engine';
import { fresh as tonk } from '../src/games/tonk/engine';
import { fresh as ultimate } from '../src/games/ultimate-tic-tac-toe/engine';
import { start as uno } from '../src/games/uno/engine';
import { fresh as yahtzee, categories } from '../src/games/yahtzee/engine';

// Terminal snapshots exercise layout, not scoring (covered by the engine suites).
const free = freecell();
const sol = solitaire();
const suits = ['S','H','D','C'] as const;
const foundations = suits.map((suit,i)=>Array.from({length:13},(_,j)=>({id:i*13+j,rank:j+1,suit})));
const solFoundations = Object.fromEntries(suits.map((suit,i)=>[suit,foundations[i].map(c=>({...c,id:String(c.id),up:true}))]));
let bj = blackjackDeal(blackjack(),10);
if(bj.phase==='player')bj=stand(bj);
while(bj.phase==='dealer')bj=dealerStep(bj);
const cf = connectFour(); cf[5].splice(0,4,1,1,1,1);
const sdk = sudoku();
const wl = {answer:"APPLE",guesses:[],input:"",daily:null,wins:0,losses:0};
const sp = startHand();
const spSummary = scoreHand([3,3,4,3],[4,3,4,2],[0,0]);
const ut = ultimate();
const emptyHand=[[],[],[],[]];
type Case = [slug:string,key:string,state:unknown,board:string,status:string,record?:string];
const cases:Case[] = [
  ['tic-tac-toe','arcade.tictactoe.board.v1',['X','X','X','O','O',null,null,null,null],'.board','.status','.scoreboard'],
  ['connect-four','arcade:connectfour:board',cf,'.connect-grid','.arc-message','.arc-score'],
  ['ultimate-tic-tac-toe','arcade:ultimate-ttt:v1',{...ut,winner:'X',boards:['X','X','X',null,null,null,null,null,null]},'.utt-board','.arc-message','.arc-score'],
  ['chess','arcade:chess:v1',{fen:'7k/5Q2/6K1/8/8/8/8/8 b - - 0 1',history:[],complete:true,record:{wins:0,losses:0,draws:1}},'.chess-board','.arc-message','.chess-history'],
  ['checkers','arcade:checkers:v1',{board:checkers().map(row=>row.map(v=>v<0?0:v)),turn:-1,forced:null,finished:1,record:{wins:1,losses:0}},'.checkers-grid','.arc-message','.arc-score'],
  ['chinese-checkers','arcade:chinese-checkers:v1',{...chineseCheckers(),winner:0,moves:40,record:[1,0]},'.cc-board','.arc-message','.arc-score'],
  ['reversi','arcade:reversi:v1',{...reversi(),board:Array(64).fill(1),winner:1,record:[1,0],message:'You win!'},'.ex-reversi','.arc-message','.arc-score'],
  ['mancala','arcade:mancala:v1',{...mancala(),pits:[0,0,0,0,0,0,30,0,0,0,0,0,0,18],winner:0,record:[1,0],message:'You win!'},'.ex-mancala','.arc-message','.arc-score'],
  ['backgammon','arcade:backgammon:v1',{...backgammon(),winner:0,off:[15,0],games:[1,0]},'.bg-board','.arc-message','.arc-score'],
  ['battleship','arcade:battleship:v1',{...battleship(),winner:0,record:[1,0],message:'You win!'},'.ex-fleets','.arc-message','.arc-score'],
  ['hearts','arcade:hearts:v1',{...hearts(),stage:'hand-end',hands:emptyHand,scores:[0,8,8,10],winner:null},'.hearts-table','.arc-message','.arc-score'],
  ['euchre','arcade:euchre:v1',{...euchre(),phase:'round-end',hands:emptyHand,scores:[2,0],winner:null,message:'Hand complete'},'.ex-card-table','.arc-message','.game-record'],
  ['cribbage','arcade:cribbage:v1',{...cribbage(),phase:'round-end',hands:[[],[]],scores:[20,15],winner:null,message:'Hand complete'},'.arc-game','.arc-message','.arc-score'],
  ['spades','arcade.spades.match.v1',{...sp,stage:'hand-end',hands:emptyHand,bids:[3,3,4,3],tricks:[4,3,4,2],trickNumber:13,summary:{scores:spSummary,winner:null}},'.sp-table','.sp-message','.sp-summary-grid'],
  ['tonk','arcade:tonk:v1',{...tonk(),phase:'round-end',winner:0,message:'You win!',scores:[1,0]},'.tonk-table','.arc-message','.arc-score'],
  ['gin-rummy','arcade:gin-rummy:v1',{...gin(),phase:'round-end',winner:0,message:'You win!',scores:[25,0]},'.ex-card-table','.arc-message','.arc-score'],
  ['go-fish','arcade:go-fish:v1',{...goFish(),phase:'done',hands:[[],[]],deck:[],books:[[1,2,3,4,5,6,7],[8,9,10,11,12,13]],message:'Game over'},'.fish-table','.arc-message','.arc-score'],
  ['dominoes','arcade:dominoes:v1',{...dominoes(),finished:0,hands:emptyHand},'.dom-table','.arc-message','.arc-score'],
  ['uno','arcade:uno:v2',{...uno(),winner:0,wins:[1,0,0,0],message:'You win!'},'.ex-uno-table','.arc-message','.game-record'],
  ['blackjack','arcade:blackjack:v1',bj,'.bj-table','.arc-message','.game-record'],
  ['farkle','arcade:farkle:v1',{...farkle(),winner:0,score:[10000,6500],phase:'done',message:'You win!'},'.dice-tray','.arc-message','.game-record'],
  ['yahtzee','arcade:yahtzee:v1',{...yahtzee(),finished:true,scores:Object.fromEntries(categories.map(c=>[c,0]))},'.yh-scores','.arc-message','.arc-score'],
  ['wordle','arcade:wordle:v1',{...wl,guesses:[wl.answer],wins:1},'.word-grid','.arc-message','.arc-score'],
  ['hangman','arcade:hangman:v1',{answer:'CAT',guesses:['C','A','T'],history:['CAT']},'.hm-panel','.hm-tools strong'],
  ['rock-paper-scissors','arcade:rps:v1',{round:{player:0,computer:2},score:{wins:1,losses:0,draws:0}},'.duel','.arc-message','.arc-score'],
  ['freecell-solitaire','arcade:freecell:v1',{...free,tableau:Array.from({length:8},()=>[]),free:[null,null,null,null],foundations,wins:1},'.free-board','.arc-message','.arc-score'],
  ['spider-solitaire','arcade:spider:v1',{...spider(),tableau:Array.from({length:10},()=>[]),stock:[],completed:8,wins:1},'.spider-board','.arc-message','.arc-score'],
  ['snake','arcade:snake:checkpoint:v1',{...snake(),status:'lost',score:30},'.snake-field','.arc-message'],
  ['memory','arcade:memory:v1',{...memory(),matched:Array.from({length:12},(_,i)=>i),moves:6,seconds:20},'.memory-board','.memory-status','.memory-best'],
  ['solitaire','arcade:solitaire:v1',{...sol,tableau:Array.from({length:7},()=>[]),stock:[],waste:[],foundations:solFoundations,foundationSlots:suits,wins:1},'.sol-tableau','.arc-message'],
  ['sudoku','arcade:sudoku:v1',{...sdk,board:sdk.solution,won:true},'.sudoku-board','.arc-message','.arc-info'],
  ['sum-logic','arcade:sum-logic:v1',{...sumLogic(),won:true},'.sum-grid','.arc-message','.arc-info'],
];

for (const [slug,key,state,board,status,record] of cases) {
  test(slug+' result continuation follows play and feedback before details',async({page})=>{
    await page.setViewportSize({width:360,height:640});
    await page.addInitScript(({key,state})=>localStorage.setItem(key,JSON.stringify(state)),{key,state});
    await page.goto('/games/'+slug+'/');
    const result=page.locator('.round-finish[open]');
    await expect(result).toBeVisible();
    await result.getByRole('button',{name:'View game'}).click();
    const action=page.locator('button[data-reviewed]');
    await expect(action).toBeVisible();
    await expect(action).toBeEnabled();
    await expect(action).toHaveClass(/round-next/);
    for(const [width,height] of [[360,640],[390,844],[768,1024],[1024,768],[1366,768],[1440,900]]){
      await page.setViewportSize({width,height});
      const layout=await action.evaluate((el,{board,status,record})=>{
        const root=el.closest('.game-content')!;
        const before=(s:string)=>Boolean(root.querySelector(s)?.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING);
        const after=(s:string)=>Boolean(el.compareDocumentPosition(root.querySelector(s)!)&Node.DOCUMENT_POSITION_FOLLOWING);
        const rect=el.getBoundingClientRect();
        return {board:before(board),status:before(status),record:!record||after(record),height:rect.height,overflow:document.documentElement.scrollWidth>innerWidth};
      },{board,status,record});
      expect.soft(layout,slug+' at '+width).toMatchObject({board:true,status:true,record:true,overflow:false});
      expect.soft(layout.height).toBeGreaterThanOrEqual(44);
    }
    const label = (await action.innerText()).trim();
    const menu = page.getByRole('button',{name:'Game menu'});
    await menu.click();
    const menuAction = page.locator('.solo-options').getByRole('button',{name:label,exact:true});
    await expect(menuAction).toHaveCount(1);
    await expect(menuAction).toBeVisible();
    await expect(menuAction).toBeEnabled();
    if (slug === 'wordle' || slug === 'memory' || slug === 'tic-tac-toe') {
      await menuAction.click();
      await expect(confirmation(page)).toHaveCount(0);
      await expect(menu).toHaveAttribute('aria-expanded','false');
      if (slug === 'wordle') {
        await expect(page.locator('.arc-score')).toContainText('Wins 1');
        await menu.click();
        await expect(menuAction).toBeEnabled();
        await menu.click();
      }
    } else {
      await menu.click();
      await action.click();
    }
    await expect(page.locator('button[data-reviewed]')).toHaveCount(0);
  });
}

test('Wordle menu restart preserves an in-progress word when cancelled',async({page})=>{
  await page.addInitScript(({wl})=>localStorage.setItem('arcade:wordle:v1',JSON.stringify({...wl,input:'STA',wins:2})),{wl});
  await page.goto('/games/wordle/');
  const menu=page.getByRole('button',{name:'Game menu'});
  await menu.click();
  const action=page.locator('.solo-options').getByRole('button',{name:'New word',exact:true});
  await action.click();
  await answerConfirm(page,false,'Replace this puzzle?');
  await expect(page.locator('.word-tile').first()).toHaveText('S');
  await menu.click();
  await action.click();
  await answerConfirm(page,true);
  await expect(page.locator('.word-tile').first()).toHaveText('');
  await expect(page.locator('.arc-score')).toContainText('Wins 2');
});


test('Tonk immediately settled new round gets a new result dialog',async({page})=>{
  const state={...tonk(()=>.5),phase:'round-end',winner:0,scores:[1,0],round:1};
  await page.addInitScript(state=>localStorage.setItem('arcade:tonk:v1',JSON.stringify(state)),state);
  await page.goto('/games/tonk/');
  await page.locator('.round-finish[open]').getByRole('button',{name:'View game'}).click();
  await page.evaluate(()=>{Math.random=()=>.2});
  await page.getByRole('button',{name:'Game menu'}).click();
  await page.locator('#game-options').getByRole('button',{name:'New round',exact:true}).click();
  await expect(page.locator('.arc-score')).toContainText('Round 2');
  await expect(page.locator('.round-finish[open]')).toContainText('Natural Tonk');
  await expect(page.locator('button[data-reviewed]')).toHaveCount(0);
});

test('Tonk stays in lobby and drawer In Progress between rounds, and leaves once the game is won',async({page})=>{
  const key='arcade:tonk:v1';
  const deal=tonk(()=>.5,[6,3],4);
  const total=(cards:typeof deal.hands[0])=>cards.reduce((sum,c)=>sum+Math.min(10,c.rank),0);
  if(total(deal.hands[0])>=total(deal.hands[1]))deal.hands.reverse();
  expect(total(deal.hands[0])).toBeLessThan(total(deal.hands[1]));
  const active={...deal,started:true};
  await page.addInitScript(({key,active})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(active));
  },{key,active});
  await page.goto('/');
  const progress=page.getByRole('region',{name:'In Progress'});
  await expect(progress.getByRole('link',{name:'Play Tonk',exact:true})).toBeVisible();
  await progress.getByRole('link',{name:'Play Tonk',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('[data-solo-game]')?.hasAttribute('inert'));
  await page.getByRole('button',{name:'Game menu'}).click();
  const newRound=page.locator('#game-options').getByRole('button',{name:'New round',exact:true});
  await expect(newRound).toBeVisible();
  await newRound.click();
  await answerConfirm(page,false);
  await expect(page.locator('.arc-score')).toContainText('Round 4');
  // Dismiss an open menu if cancelling replacement leaves it open.
  if(await page.getByRole('button',{name:'Game menu'}).getAttribute('aria-expanded')==='true')await page.getByRole('button',{name:'Game menu'}).click();
  await page.getByRole('button',{name:/^Knock \(/}).click();
  await answerConfirm(page,true);
  const result=page.locator('.round-finish[open]');
  await expect(result).toContainText('You win the round!');
  await expect(result.getByRole('button',{name:'New round',exact:true})).toBeVisible();
  await result.getByRole('link',{name:'Back to Lobby'}).click();
  await expect(progress.getByRole('link',{name:'Play Tonk',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Open navigation'}).click();
  const nav=page.getByRole('navigation',{name:'Arcade navigation'});
  await nav.getByRole('button',{name:'In Progress',exact:true}).click();
  await expect(nav.locator('#nav-progress').getByRole('link',{name:'Tonk',exact:true})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('region',{name:'All Games'}).getByRole('link',{name:'Play Tonk',exact:true}).click();
  await result.getByRole('button',{name:'View game'}).click();
  await page.evaluate(()=>{Math.random=()=>.5});
  await page.getByRole('button',{name:'New round',exact:true}).click();
  await expect(page.locator('.arc-score')).toContainText('Round 5');
  await expect(page.locator('.arc-score')).toContainText('Your points 7');
  await page.goto('/');
  await expect(progress.getByRole('link',{name:'Play Tonk',exact:true})).toBeVisible();
  await page.getByRole('region',{name:'All Games'}).getByRole('link',{name:'Play Tonk',exact:true}).click();
  await page.getByRole('button',{name:/^Draw stock/}).click();
  await page.evaluate(({key,done})=>localStorage.setItem(key,JSON.stringify(done)),{key,done:{...active,phase:'round-end',winner:0,scores:[10,3]}});
  await page.goto('/');
  await expect(page.getByRole('region',{name:'All Games'}).getByRole('link',{name:'Play Tonk',exact:true})).toBeVisible();
  await expect(progress.getByRole('link',{name:'Play Tonk',exact:true})).toHaveCount(0);
});
