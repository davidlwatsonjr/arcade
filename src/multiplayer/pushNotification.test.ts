import {describe,expect,it} from 'vitest';
import {multiplayerGames} from './games';
import {matchNotification,matchNotificationUrl,mustShowEveryPush,pushBadge} from './pushNotification';

const origin='https://arcade.example';
const match='12345678-1234-4000-8000-123456789012';
describe('background match notifications',()=>{
  it('uses the full-color icon and a separate monochrome status badge for every supported game',()=>{
    for(const game of multiplayerGames){
      const url=origin+'/games/'+game+'/#match='+match;
      expect(matchNotification(url,origin)).toEqual({
        body:'There’s an update in one of your matches.',
        icon:'/icon-192.png',badge:pushBadge,tag:'arcade-'+match,data:url,
      });
      expect(matchNotificationUrl(url,origin)?.href).toBe(url);
    }
    expect(pushBadge).toBe('/notification-badge.png');
  });
  it('opens Friends without identifying anyone, and nothing else there',()=>{
    const url=origin+'/#friends';
    expect(matchNotification(url,origin)).toEqual({
      body:'You have something new in Friends.',icon:'/icon-192.png',badge:pushBadge,tag:'arcade-friends',data:url,
    });
    for(const other of ['/#friends=1','/?name=Ana#friends','/privacy/#friends','/#sign-in','https://elsewhere.example/#friends'])
      expect(matchNotification(other,origin)).toBeNull();
  });
  it('requires a visible notification for every push only on WebKit',()=>{
    expect(mustShowEveryPush('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148')).toBe(true);
    expect(mustShowEveryPush('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36')).toBe(false);
    expect(mustShowEveryPush('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe(false);
  });
  it('routes without URL.parse, which older iOS versions lack',()=>{
    const parse=URL.parse;
    Object.defineProperty(URL,'parse',{configurable:true,writable:true,value:undefined});
    try{expect(matchNotificationUrl('/games/reversi/#match='+match,origin)?.pathname).toBe('/games/reversi/');}
    finally{Object.defineProperty(URL,'parse',{configurable:true,writable:true,value:parse});}
  });
  it('rejects malformed or cross-origin routes and private invitation data',()=>{
    for(const url of [null,'https://elsewhere.example/games/reversi/#match='+match,
      '/games/wordle/#match='+match,'/games/reversi/?private=token#match='+match,
      '/games/reversi/#match='+match+'&invite=secret','/games/reversi/#match=bad']){
      expect(matchNotificationUrl(url,origin)).toBeNull();
      expect(matchNotification(url,origin)).toBeNull();
    }
  });
});
