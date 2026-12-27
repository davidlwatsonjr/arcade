import {describe,it,expect} from 'vitest';
import {normalizeSectionOrder,moveSection,orderGroups} from './sectionOrder';

describe('Lobby section order',()=>{
 it('defaults to In Progress, New & Improved, Pinned',()=>{
   expect(normalizeSectionOrder(undefined)).toEqual(['in-progress','new-improved','pinned']);
   expect(normalizeSectionOrder(null)).toEqual(['in-progress','new-improved','pinned']);
 });
 it('keeps valid unique choices and restores missing sections',()=>{
   expect(normalizeSectionOrder(['pinned','all-games','pinned','unknown',null])).toEqual(['pinned','in-progress','new-improved']);
   expect(normalizeSectionOrder('pinned')).toEqual(['in-progress','new-improved','pinned']);
 });
 it('moves one position and cannot move beyond either end',()=>{
   const original=['in-progress','new-improved','pinned'];
   const moved=moveSection(original,'pinned',-1);
   expect(moved).toEqual(['in-progress','pinned','new-improved']);
   expect(moveSection(moved,'pinned',-1)).toEqual(['pinned','in-progress','new-improved']);
   expect(moveSection(moved,'in-progress',-1)).toEqual(moved);
   expect(moveSection(moved,'new-improved',1)).toEqual(moved);
   expect(moveSection(moved,'pinned',1)).toEqual(original);
   expect(original).toEqual(['in-progress','new-improved','pinned']);
 });
 it('projects the saved order with absent sections omitted and All Games last',()=>{
   const groups=['In Progress','Pinned','All Games'].map(title=>({title,games:[]}));
   const order=['new-improved','pinned','in-progress'];
   expect(orderGroups(groups,order).map(g=>g.title)).toEqual(['Pinned','In Progress','All Games']);
   const recent={title:'New & Improved',games:[]};
   expect(orderGroups([...groups,recent],order).map(g=>g.title)).toEqual(['New & Improved','Pinned','In Progress','All Games']);
 });
});
