import {describe,expect,it} from 'vitest';
import {multiplayerGames} from './games';
import {matchNotification,matchNotificationUrl,pushBadge} from './pushNotification';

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
  it('rejects malformed or cross-origin routes and private invitation data',()=>{
    for(const url of [null,'https://elsewhere.example/games/reversi/#match='+match,
      '/games/wordle/#match='+match,'/games/reversi/?private=token#match='+match,
      '/games/reversi/#match='+match+'&invite=secret','/games/reversi/#match=bad']){
      expect(matchNotificationUrl(url,origin)).toBeNull();
      expect(matchNotification(url,origin)).toBeNull();
    }
  });
});
