/* A compact board for the computer player. chess.js stays the authority on rules and saves,
 * but its move lists are far too slow to search with. engine.test.ts holds the two together. */
export type Level='easy'|'medium'|'hard';
export type Limits={nodes?:number;ms?:number};
export type Step={from:string;to:string;promotion?:string};

const pawn=1,knight=2,bishop=3,rook=4,queen=5,king=6;
const letters=' pnbrqk';
// White pieces are positive and black negative, on a 16-wide board whose right half is off limits.
const worth=[0,100,320,330,500,900,20000];
const mate=100000;
const leaps={
  [knight]:[-33,-31,-18,-14,14,18,31,33],
  [bishop]:[-17,-15,15,17],
  [rook]:[-16,-1,1,16],
  [king]:[-17,-16,-15,-1,1,15,16,17],
} as Record<number,number[]>;
leaps[queen]=leaps[king];

// A move is from | to<<7 | promotion<<14.
const from=(m:number)=>m&127,to=(m:number)=>m>>7&127,promoted=(m:number)=>m>>14;
const index=(name:string)=>(8-Number(name[1]))*16+'abcdefgh'.indexOf(name[0]);
const label=(at:number)=>'abcdefgh'[at&15]+(8-(at>>4));

let seed=0x2f6e2b1;
const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed;};
const pieceKeys=Array.from({length:13*128*2},random),castleKeys=Array.from({length:32},random),passKeys=Array.from({length:256},random);
const [turnLow,turnHigh]=[random(),random()];
// Moving from or to these squares ends castling on that side.
const keeps=new Uint8Array(128).fill(15);
keeps[index('e1')]=12;keeps[index('h1')]=14;keeps[index('a1')]=13;keeps[index('e8')]=3;keeps[index('h8')]=11;keeps[index('a8')]=7;

export class Board{
  private at=new Int8Array(128);
  private kings=[0,0];
  private side=1;
  private castling=0;
  private pass=-1;
  private quiet=0;
  private low=0;
  private high=0;
  private seen:number[]=[];
  private undoStack:number[][]=[];
  nodes=0;

  constructor(fen:string){
    const [rows,side,castling,pass,quiet]=fen.split(' ');
    rows.split('/').forEach((row,r)=>{let c=0;for(const ch of row){
      if(ch>='1'&&ch<='8'){c+=Number(ch);continue;}
      const type=letters.indexOf(ch.toLowerCase());
      this.put(r*16+c++,ch===ch.toLowerCase()?-type:type);
    }});
    this.side=side==='w'?1:-1;
    if(this.side<0)this.flip();
    this.setCastling(['K','Q','k','q'].reduce((bits,ch,i)=>bits|(castling.includes(ch)?1<<i:0),0));
    if(pass&&pass!=='-')this.setPass(index(pass));
    this.quiet=Number(quiet)||0;
    this.seen=[this.key()];
  }
  private key(){return (this.high>>>0)*0x200000+(this.low>>>11);}
  private hash(piece:number,at:number){const i=((piece+6)*128+at)*2;this.low^=pieceKeys[i];this.high^=pieceKeys[i+1];}
  private put(at:number,piece:number){
    if(this.at[at])this.hash(this.at[at],at);
    this.at[at]=piece;
    if(piece)this.hash(piece,at);
    if(piece===king)this.kings[0]=at;else if(piece===-king)this.kings[1]=at;
  }
  private flip(){this.low^=turnLow;this.high^=turnHigh;}
  private setCastling(bits:number){
    this.low^=castleKeys[this.castling*2]^castleKeys[bits*2];this.high^=castleKeys[this.castling*2+1]^castleKeys[bits*2+1];this.castling=bits;
  }
  private setPass(at:number){
    if(this.pass>=0){this.low^=passKeys[this.pass*2];this.high^=passKeys[this.pass*2+1];}
    if(at>=0){this.low^=passKeys[at*2];this.high^=passKeys[at*2+1];}
    this.pass=at;
  }
  private attacked(at:number,by:number){
    const b=this.at;
    // A white pawn attacks upward, so it stands below the square it attacks.
    for(const d of [15,17]){const p=at+by*d;if(!(p&0x88)&&b[p]===by*pawn)return true;}
    for(const d of leaps[knight]){const p=at+d;if(!(p&0x88)&&b[p]===by*knight)return true;}
    for(const d of leaps[king]){
      const straight=d===-16||d===-1||d===1||d===16;
      for(let p=at+d,near=true;!(p&0x88);p+=d,near=false){
        const piece=b[p]*by;
        if(!b[p])continue;
        if(piece===queen||piece===(straight?rook:bishop)||near&&piece===king)return true;
        break;
      }
    }
    return false;
  }
  get check(){return this.attacked(this.kings[this.side>0?0:1],-this.side);}
  private pseudo(noisy=false){
    const b=this.at,side=this.side,list:number[]=[];
    const add=(a:number,z:number,promotes=false)=>{
      if(!promotes){list.push(a|z<<7);return;}
      for(const type of noisy?[queen]:[queen,knight,rook,bishop])list.push(a|z<<7|type<<14);
    };
    for(let a=0;a<120;a++){
      if(a&0x88){a+=7;continue;}
      const type=b[a]*side;
      if(type<=0)continue;
      if(type===pawn){
        const one=a-side*16,last=(one>>4)===(side>0?0:7);
        if(!(one&0x88)&&!b[one]){
          if(last||!noisy)add(a,one,last);
          const two=one-side*16;
          if(!noisy&&(a>>4)===(side>0?6:1)&&!b[two])add(a,two);
        }
        for(const d of [-1,1]){const z=one+d;if(!(z&0x88)&&(b[z]*side<0||z===this.pass))add(a,z,last);}
        continue;
      }
      for(const d of leaps[type])for(let z=a+d;!(z&0x88);z+=d){
        if(b[z]*side>0)break;
        if(b[z]||!noisy)add(a,z);
        if(b[z]||type===knight||type===king)break;
      }
      if(type===king&&!noisy){
        const rights=side>0?this.castling:this.castling>>2;
        if(rights&3&&!this.attacked(a,-side)){
          if(rights&1&&!b[a+1]&&!b[a+2]&&!this.attacked(a+1,-side))add(a,a+2);
          if(rights&2&&!b[a-1]&&!b[a-2]&&!b[a-3]&&!this.attacked(a-1,-side))add(a,a-2);
        }
      }
    }
    return list;
  }
  /** Plays a move, or takes it back and returns false when it leaves the king in check. */
  play(m:number){
    const b=this.at,side=this.side,a=from(m),z=to(m),piece=b[a],type=piece*side;
    const passing=type===pawn&&z===this.pass,victim=passing?z+side*16:z,taken=b[victim];
    this.undoStack.push([m,piece,victim,taken,this.castling,this.pass,this.quiet,this.low,this.high]);
    if(taken)this.put(victim,0);
    this.put(a,0);
    this.put(z,promoted(m)?promoted(m)*side:piece);
    if(type===king&&Math.abs(z-a)===2){const right=z>a;this.put(right?z+1:z-2,0);this.put(right?z-1:z+1,rook*side);}
    if(this.castling)this.setCastling(this.castling&keeps[a]&keeps[z]);
    this.side=-side;this.flip();
    this.quiet=type===pawn||taken?0:this.quiet+1;
    this.setPass(-1);
    if(type===pawn&&Math.abs(z-a)===32&&this.canPass(z,side))this.setPass(a-side*16);
    this.seen.push(this.key());
    if(!this.attacked(this.kings[side>0?0:1],-side))return true;
    this.back();
    return false;
  }
  // The square behind a double step only matters, and only changes the position, if a pawn can really capture there.
  private canPass(z:number,side:number){
    const b=this.at,at=z+side*16,own=this.kings[side>0?1:0];
    for(const d of [-1,1]){
      const p=z+d;
      if(p&0x88||b[p]!==-side)continue;
      b[p]=0;b[at]=-side;b[z]=0;
      const safe=!this.attacked(own,side);
      b[p]=-side;b[at]=0;b[z]=side;
      if(safe)return true;
    }
    return false;
  }
  back(){
    const [m,piece,victim,taken,castling,pass,quiet,low,high]=this.undoStack.pop()!;
    const side=piece>0?1:-1,a=from(m),z=to(m);
    if(Math.abs(piece)===king&&Math.abs(z-a)===2){const right=z>a;this.put(right?z-1:z+1,0);this.put(right?z+1:z-2,rook*side);}
    this.put(z,0);
    if(taken)this.put(victim,taken);
    this.put(a,piece);
    this.side=side;this.castling=castling;this.pass=pass;this.quiet=quiet;this.low=low;this.high=high;
    this.seen.pop();
  }
  moves(){return this.pseudo().filter(m=>this.play(m)&&(this.back(),true));}
  private stuck(){for(const m of this.pseudo())if(this.play(m)){this.back();return false;}return true;}
  /** How often this position has come up, counting now. */
  private times(){
    let count=0;const last=this.seen.length-1,key=this.seen[last];
    for(let i=last;i>=0&&i>=last-this.quiet;i-=2)if(this.seen[i]===key)count++;
    return count;
  }
  private bare(){
    let minors=0,knights=0,shades=0;
    for(let a=0;a<120;a++){
      if(a&0x88){a+=7;continue;}
      const type=Math.abs(this.at[a]);
      if(!type||type===king)continue;
      if(type!==knight&&type!==bishop)return false;
      minors++;
      if(type===knight)knights++;else shades|=1<<((a>>4)+a&1);
    }
    return minors<=1||!knights&&shades!==3;
  }
  get drawn(){return this.quiet>=100||this.times()>=3||this.bare();}
  find(step:Step){
    const a=index(step.from),z=index(step.to),type=step.promotion?letters.indexOf(step.promotion):0;
    return a|z<<7|type<<14;
  }
  step(m:number):Step{return {from:label(from(m)),to:label(to(m)),...(promoted(m)?{promotion:letters[promoted(m)]}:{})};}

  /** Material and simple placement, from the side to move. Easy and Medium use nothing else. */
  private plain(){
    let total=0;
    for(let a=0;a<120;a++){
      if(a&0x88){a+=7;continue;}
      const piece=this.at[a];
      if(!piece)continue;
      const type=Math.abs(piece),r=a>>4,c=a&15,white=piece>0;
      const bonus=type===pawn?(white?7-r:r)*3:type===knight||type===bishop?(7-Math.abs(3.5-c)-Math.abs(3.5-r))*5:0;
      total+=white?worth[type]+bonus:-worth[type]-bonus;
    }
    return total*this.side;
  }
  /** The fixed-depth search Chess has always used. */
  private look(depth:number,alpha:number,beta:number):number{
    this.nodes++;
    if(this.drawn&&!(this.check&&this.stuck()))return 0;
    if(!depth)return this.stuck()?this.check?-mate:0:this.plain();
    let best=-Infinity;
    for(const m of this.pseudo().sort((x,y)=>Math.abs(this.at[to(y)])-Math.abs(this.at[to(x)]))){
      if(!this.play(m))continue;
      const score=-this.look(depth-1,-beta,-alpha);
      this.back();
      if(score>best)best=score;
      if(best>alpha)alpha=best;
      if(alpha>=beta)break;
    }
    return best===-Infinity?this.check?-mate:0:best;
  }
  /** `steps` keep their order, so equal scores always give the same choice. */
  fixed(steps:Step[],depth:number){
    let best=-Infinity,choice=steps[0];
    for(const step of steps){
      const m=this.find(step),passing=Math.abs(this.at[from(m)])===pawn&&to(m)===this.pass;
      const bonus=(passing?worth[pawn]:worth[Math.abs(this.at[to(m)])])*.025;
      if(!this.play(m))continue;
      // Anything that cannot beat the best so far only needs to be shown not to.
      const score=bonus-this.look(depth,-Infinity,bonus-best);
      this.back();
      if(score>best){best=score;choice=step;}
    }
    return choice;
  }

  /** Hard also values development, king shelter, passed pawns and active rooks. */
  private judge(){
    const b=this.at;let total=0,force=0;
    const files=[new Int8Array(10),new Int8Array(10)],bishops=[0,0];
    for(let a=0;a<120;a++){
      if(a&0x88){a+=7;continue;}
      const piece=b[a];if(!piece)continue;
      const type=Math.abs(piece),us=piece>0?0:1,c=(a&15)+1;
      if(type===pawn)files[us][c]++;
      else if(type!==king){force+=type===queen?4:type===rook?2:1;if(type===bishop)bishops[us]++;}
    }
    const late=force<=8;
    for(let a=0;a<120;a++){
      if(a&0x88){a+=7;continue;}
      const piece=b[a];if(!piece)continue;
      const type=Math.abs(piece),us=piece>0?0:1,them=1-us,c=(a&15)+1,row=us?7-(a>>4):a>>4; // row 7 is home
      const center=7-Math.abs(3.5-(a&15))-Math.abs(3.5-(a>>4));
      let value=worth[type];
      if(type===pawn){
        value+=(6-row)*4+(c>3&&c<6&&row<=4?12:0);
        if(files[us][c]>1)value-=10;
        if(!files[us][c-1]&&!files[us][c+1])value-=10;
        // Their nearest pawn on these files, counted from our side, must already be behind this one.
        if([c-1,c,c+1].every(f=>!files[them][f]||this.passed(f-1,row,us)))value+=[0,120,70,40,20,10,5,0][row]*(late?1.5:1);
      }else if(type===knight||type===bishop)value+=center*5-(row===7?12:0);
      else if(type===rook)value+=(files[us][c]?0:files[them][c]?10:20)+(row===1?20:0);
      else if(type===queen)value+=late?center*2:0;
      else if(late)value+=center*6;
      else{
        value+=c>6||c<4?25:-15;if(row<7)value-=20*(7-row);
        for(const f of [c-1,c,c+1])if(f>0&&f<9&&files[us][f])value+=8;
      }
      total+=us?-value:value;
    }
    total+=(bishops[0]>1?30:0)-(bishops[1]>1?30:0);
    return Math.round(total*this.side)+8;
  }
  private passed(file:number,row:number,us:number){
    for(let r=row-1;r>0;r--)if(this.at[(us?7-r:r)*16+file]===(us?pawn:-pawn))return false;
    return true;
  }

  /** Deepens one move at a time until a limit is reached, following captures and checks to a quiet end. */
  deepen(steps:Step[],{nodes=Infinity,ms=Infinity}:Limits){
    const deadline=performance.now()+ms,start=this.nodes,table=new Map<number,[number,number,number,number]>();
    const killers:number[]=[],credit=new Int32Array(1<<14);
    let stopped=false;
    const tick=()=>{if(this.nodes-start>=nodes||!(this.nodes&1023)&&performance.now()>deadline)stopped=true;return stopped;};
    const order=(list:number[],first:number,ply:number)=>{
      const rank=(m:number)=>{
        if(m===first)return 1e9;
        const taken=Math.abs(this.at[to(m)]);
        if(taken||promoted(m))return 1e8+(worth[taken]+(worth[promoted(m)]||0))*10-Math.abs(this.at[from(m)]);
        return m===killers[ply]?1e7:credit[m&16383];
      };
      return list.map(m=>[rank(m),m]).sort((x,y)=>y[0]-x[0]).map(x=>x[1]);
    };
    const settle=(alpha:number,beta:number,ply:number):number=>{
      this.nodes++;
      if(tick())return 0;
      const check=this.check;let best=-Infinity;
      if(!check){best=this.judge();if(best>=beta||ply>40)return best;if(best>alpha)alpha=best;}
      let any=false;
      for(const m of order(this.pseudo(!check),0,ply)){
        if(!this.play(m))continue;
        any=true;
        const score=-settle(-beta,-alpha,ply+1);
        this.back();
        if(stopped)return 0;
        if(score>best)best=score;
        if(best>alpha)alpha=best;
        if(alpha>=beta)break;
      }
      return check&&!any?ply-mate:best;
    };
    const search=(depth:number,alpha:number,beta:number,ply:number,rest=false):number=>{
      if(this.times()>1&&(this.times()>2||this.recent(ply))||this.quiet>=100||this.bare())return this.check&&this.stuck()?ply-mate:0;
      const check=this.check;
      if(check)depth++;
      if(depth<=0)return settle(alpha,beta,ply);
      this.nodes++;
      if(tick())return 0;
      const key=this.key(),known=table.get(key);
      if(known&&known[0]>=depth){
        const score=known[1]>mate-500?known[1]-ply:known[1]<500-mate?known[1]+ply:known[1];
        if(!known[2]||known[2]>0&&score>=beta||known[2]<0&&score<=alpha)return score;
      }
      // If doing nothing is already good enough, a real move will be too.
      if(!check&&!rest&&depth>=3&&beta<mate-500&&this.force()){
        const pass=this.pass,quiet=this.quiet;
        this.side=-this.side;this.flip();this.setPass(-1);this.quiet=0;this.seen.push(this.key());
        const score=-search(depth-3,-beta,1-beta,ply+1,true);
        this.seen.pop();this.quiet=quiet;this.setPass(pass);this.flip();this.side=-this.side;
        if(stopped)return 0;
        if(score>=beta)return score<mate-500?score:beta;
      }
      const floor=alpha;let best=-Infinity,choice=0,count=0;
      for(const m of order(this.pseudo(),known?known[3]:0,ply)){
        const calm=!this.at[to(m)]&&!promoted(m);
        if(!this.play(m))continue;
        count++;
        let score:number;
        if(count===1)score=-search(depth-1,-beta,-alpha,ply+1);
        else{
          const less=calm&&!check&&depth>=3&&count>4&&!this.check?1:0;
          score=-search(depth-1-less,-alpha-1,-alpha,ply+1);
          if(score>alpha&&(less||score<beta))score=-search(depth-1,-beta,-alpha,ply+1);
        }
        this.back();
        if(stopped)return 0;
        if(score>best){best=score;choice=m;}
        if(best>alpha)alpha=best;
        if(alpha>=beta){if(calm){killers[ply]=m;credit[m&16383]+=depth*depth;}break;}
      }
      if(!count)return check?ply-mate:0;
      table.set(key,[depth,best>mate-500?best+ply:best<500-mate?best-ply:best,best>=beta?1:best<=floor?-1:0,choice]);
      return best;
    };
    let root=steps.map(step=>this.find(step));
    if(root.length===1)return steps[0];
    let choice=root[0];
    for(let depth=1;depth<40&&!stopped;depth++){
      let alpha=-Infinity;
      for(const m of [...root]){
        if(!this.play(m))continue;
        let score=alpha===-Infinity?-search(depth-1,-Infinity,Infinity,1):-search(depth-1,-alpha-1,-alpha,1);
        if(!stopped&&alpha!==-Infinity&&score>alpha)score=-search(depth-1,-Infinity,-alpha,1);
        this.back();
        if(stopped)break;
        if(score>alpha){alpha=score;choice=m;root=[m,...root.filter(x=>x!==m)];}
      }
      if(Math.abs(alpha)>mate-500)break;
    }
    return this.step(choice);
  }
  // A position repeated inside the search can be repeated again, so it already counts as a draw.
  private recent(ply:number){
    const last=this.seen.length-1;
    for(let i=last-2;i>=0&&i>=last-ply;i-=2)if(this.seen[i]===this.seen[last])return true;
    return false;
  }
  private force(){for(let a=0;a<120;a++){if(a&0x88){a+=7;continue;}const type=this.at[a]*this.side;if(type>pawn&&type<king)return true;}return false;}
}
