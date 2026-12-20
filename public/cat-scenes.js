// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// What Milo gives the orbit Whiskers cat (Game page style): its own pages to play on, its CI jokes and its
// screen-reader label. The cat, its physics and its look come from orbit; the game it runs is cat-game.js.

// Read the current logo only when entering. The header may be replaced on every worker update.
const portal=doc=>doc.querySelector('[data-brand] .brand-mark')?.getBoundingClientRect();

// Use the panel rim, independent of scroll positions in the chat and activity list.
export function missionScene({doc,onScreen,CAT_W,CAT_H}){
 const view=doc.querySelector('main.page-mission .mc-shell');if(!view)return null;
 const box=view.getBoundingClientRect();if(!onScreen(box))return null;
 const ledge={l:0,r:box.width,y:0,key:'mission:rim'};
 return {id:'mission',portal,view,box,plats:[ledge],floor:CAT_H,bottom:2*CAT_H,left:CAT_W/2,right:box.width-CAT_W/2};
}

/* On the Projects page the project cards are its loose boxes, every row of them: it hops from card to card, leaps up
   and drops down between the rows, and shoves them along their row. The toolbar's buttons and the stat tiles above are
   the shelves it climbs to. It comes in on the lowest row in the window, and its toys lie on the first row. */
export function homeScene({doc,win,chipY,onScreen,CAT_W,CAT_H}){
 const host=doc.querySelector('main.page-projects'),grid=host?.querySelector('.project-grid')||host?.querySelector('.swim');if(!grid)return null;
 const box=host.getBoundingClientRect(),v=grid.getBoundingClientRect();if(!onScreen(v))return null;
 const cards=[];
 grid.querySelectorAll('.project-card-wrap').forEach((e,i)=>{const r=e.getBoundingClientRect();
  if(r.width>=60&&r.height>=40)cards.push({l:r.left-box.left,r:r.right-box.left,y:r.top-box.top,home:r.top-box.top-chipY(e),perch:'pick',chip:e,key:`perch:home:${e.querySelector('[data-id]')?.dataset.id??i}`});});
 if(!cards.length){
  const y=v.top-box.top;
  return {id:'home',portal,view:grid,box,plats:[{l:v.left-box.left,r:v.right-box.left,y,key:'home:rim'}],floor:y+CAT_H,bottom:y+2*CAT_H,left:v.left-box.left+CAT_W/2,right:v.right-box.left-CAT_W/2};
 }
 const top=Math.min(...cards.map(p=>p.home)),H=win.innerHeight-box.top-CAT_H;
 const entry=Math.max(top,...cards.filter(p=>p.home<H).map(p=>p.home));
 const shelves=[...host.querySelectorAll('.toolbar .segmented,.toolbar .button,.hero-gem')].map((e,i)=>{const r=e.getBoundingClientRect();
  return r.width>=40&&r.height>=20&&r.top>=box.top+4?{l:r.left-box.left,r:r.right-box.left,y:r.top-box.top,key:`home:shelf:${i}`}:null;}).filter(Boolean);
 // The ground under the last row: what falls off the bottom cards lands and stays there, and the cat can go fetch it.
 const ground={l:v.left-box.left,r:v.right-box.left,y:v.bottom-box.top+6,key:'home:ground'};
 return {id:'home',portal,firstRow:true,view:grid,box,plats:[...shelves,...cards,ground],floor:entry+CAT_H,bottom:ground.y+CAT_H*2,left:v.left-box.left+CAT_W/2,right:v.right-box.left-CAT_W/2};
}

/* On the Tokenomics page the metric cards and the panels below them are its ledges, and the rows inside a card
   (insight, legend, headline) are the steps it climbs to reach a card's top. Nothing there moves when it lands, so it
   never shoves them. */
export function factoryScene({doc,win,onScreen,CAT_W,CAT_H}){
 const host=doc.querySelector('main.page-factory'),grid=host?.querySelector('.fx-grid');if(!grid)return null;
 const box=host.getBoundingClientRect(),v=grid.getBoundingClientRect();if(!onScreen(v))return null;
 const ledges=[...host.querySelectorAll('.fx-grid>.fx-card,.fx-page>section.panel,.fx-card :is(.fx-insight,.fx-gauge-foot,.fx-share,.fx-share-legend>*,.fx-head,.fx-legend)')].map((e,i)=>{const r=e.getBoundingClientRect();
  return r.width>=60&&r.height>=14?{l:r.left-box.left,r:r.right-box.left,y:r.top-box.top,key:`factory:ledge:${i}`}:null;}).filter(Boolean);
 if(!ledges.length)return null;
 const H=(win.innerHeight-box.top)*.7,seen=ledges.filter(p=>p.y<H),entry=Math.max(...(seen.length?seen:ledges).map(p=>p.y));
 const shelves=[...host.querySelectorAll('.toolbar .segmented,.toolbar .button')].map((e,i)=>{const r=e.getBoundingClientRect();
  return r.width>=40&&r.height>=20&&r.top>=box.top+4?{l:r.left-box.left,r:r.right-box.left,y:r.top-box.top,key:`factory:shelf:${i}`}:null;}).filter(Boolean);
 const bottom=Math.max(...ledges.map(p=>p.y));
 return {id:'factory',portal,view:grid,box,plats:[...shelves,...ledges],floor:entry+CAT_H,bottom:bottom+CAT_H*2,left:v.left-box.left+CAT_W/2,right:v.right-box.left-CAT_W/2};
}

export const JOKES=['My favorite git command is git paws.','CI is just a very slow laser pointer.','Merge conflicts are two cats who want the same box.',
 'Nine lives, and I am still waiting on E2E.','I do not have bugs. I have features with whiskers.','I would push it myself, if I had thumbs.','Waiting is my cardio.',
 'CI takes its time. I take naps.','Is it green yet? Asking for a cat.','I tried force pushing once. I knocked a glass off the table.',
 'I wrote this fix with my own paws. Mostly the left one.','Every commit is signed with a paw print.','Rerunning the checks. Third time is the charm.',
 'I will mark it ready as soon as everything is green.'];

export const LABEL='A cat at work on the PR: writing it on the PR journey, reviewing it on the PR Review Journey. Tap it for its next trick, double-click it to hear the PR line, drag to carry it.';

// Everything Milo sets on the cat besides its live callbacks.
export const CAT_OPTIONS={scenes:[homeScene,factoryScene,missionScene],room:false,pet:false,label:LABEL,jokes:JOKES,aloud:true,slide:true,follow:true,global:'miloCat',storage:'milo.cat'};
