import type {Group} from './organize';
import {recentSectionTitle} from './recent';

export const sectionTitles = {
 'in-progress':'In Progress',
 'new-improved':recentSectionTitle,
 pinned:'Pinned',
} as const;
export type SectionId=keyof typeof sectionTitles;
export const defaultSectionOrder:readonly SectionId[]=['in-progress','new-improved','pinned'];

export function normalizeSectionOrder(value:unknown):SectionId[]{
 const valid=Array.isArray(value)?value.filter((id):id is SectionId=>typeof id==='string'&&Object.hasOwn(sectionTitles,id)):[];
 return [...new Set<SectionId>([...valid,...defaultSectionOrder])];
}

export function moveSection(value:unknown,id:SectionId,direction:-1|1):SectionId[]{
 const order=normalizeSectionOrder(value);
 const from=order.indexOf(id),to=from+direction;
 if(from>=0&&to>=0&&to<order.length)[order[from],order[to]]=[order[to],order[from]];
 return order;
}

export function orderGroups(groups:Group[],value:unknown):Group[]{
 const titles=[...normalizeSectionOrder(value).map(id=>sectionTitles[id]),'All Games'];
 return titles.flatMap(title=>groups.filter(group=>group.title===title));
}
