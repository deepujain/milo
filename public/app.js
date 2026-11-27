import {providerBudgetCards} from './provider-budget.js';
import {quotaSettings,quotaProtection,quotaBlock,quotaPriority} from './quota-policy.js';
import {agentHealth} from './agent-health.js';
import {modelRows,modelRow,modelShown} from './model-catalog.js';
import * as projectLines from './project-lines.js';
// Icons adapted from Lucide (ISC). See lucide-LICENSE.txt.
import {journeySteps,goalBand,prRunActivity,runCoversPR,indexRunCoverage,runHolds,runReport,isCommandEntry,stripStage,launchOwnsPR,launchPRNumbers,sameCheck} from './run-progress.js';
import {localInMotion,orderLive,idleSince,idleSpan,hostedRunning,nameList,requestedReviewers,failingChecks,runOutcome,pushedOnHead,runBlock,upstreamWait,publicationHookBlocker,reviewGateHandoff,savedPublicationBlocker,savedRepairCommit} from './live-journey.js';
import {bulkStep,projectHealth,unanswered,effortSummary,QUIET_DAYS as STALE_DAYS,groupPRs,prGroup,prSignals,nextAction,reviewActivity,reviewDisposition,currentPRStatus,projectChecks,maintainerAsk,currentAgentNext,currentReadiness,READINESS_STATION,journeyTrouble,landed,landedAt,ownChecks,watchReport,linkedIssues,approvalHeld} from './pr-status.js';
import {e2eCovered,e2eScenarios,testingCovered,reviewGate,CHECK_CATEGORIES,category,checkState,hostedStation,dispatchMembers,handoffStatus,MINOR_SEVERITY,tagE2E,headState,headSignature,HEAD_STATIONS,HEAD_NAMES,rejectedDispatch,advisorUncovered,repairItems} from './readiness.js';
import {publicOnly} from './public-text.js';
import {commitMessageProblems,commitMessageChecks} from './commit-message.js';
import {outcomes,contradictions,findingHistory,OPEN_STATES,FINDING_WORD,approveAnywayText} from './review-evidence.js';
import {assignedStatus,mainPR} from './assigned-issues.js';
import {plainDashes,withNotVerified,rjTally,rjCoverage,rjAreas,rjProofSteps,rjChecks,rjCodeReview,rjCodeRows,rjGates,launchStop,rjMatrix,rjCheckIcon,rjScripts,RJ_VALIDATE,TJ_STATIONS,TJ_RULED,triageFrames,triageLanes,triageReasonLabel,TRIAGE_GATES,liveIssues,dependencyLabel,skippedEntries} from './review-journey.js';
import {createStyleMenu,toggleLabel,STYLE_NAMES} from './style-menu.js';
import {CAT_OPTIONS} from './cat-scenes.js';
import {PAGE_SCRIPTS,INTRO,overviewScript} from './page-scripts.js';
import {createRecordMenu} from './record-menu.js';
import './tooltip.js';
import {contextView} from './run-context-view.js';
import {recordJourney,journeyRecording} from './journey-record.js';
import {landingBurst,thanksBurst,bursting,approvedBurst,rejectedBurst} from './landing-burst.js';
import {treemap} from './treemap.js';
import {breakdownStrip} from 'orbit/charts';
import {startHalloween,JACK_SVG,BAT_SVG,RABBIT_SVG,WITCH_SVG} from './halloween.js';
import {startCrayon,PLANE_SVG,LADYBUG_SVG} from 'orbit/crayon';
import {pageMusic,sharedContext,musicButton,paintMusicButton} from './music.js';
import {mergeState} from './state-merge.js';
import {capturePage} from './share-shot.js';
import {mountCodeMap,focusCodeMap,indexMap,prView,overlapView,heatView,heatColor,chainOf,seedsOf,kindsOf,testReach,coverageView,testsFor,churnView,REACH_TEST,REACH_E2E,AREA_COLORS,PR_COLORS,HEAT,CHURN,CHURN_BADGE,CHANGED,REACHED,TESTED,E2E_ONLY,UNTESTED,TEST_FILE,RADIUS_HOPS} from './codemap.js';
// Loaded lazily so an older local server that cannot serve it still renders every other page.
/* ───────────────────────── Primitives ───────────────────────── */

const ICONS={
 grid:'<rect width="7" height="7" x="3" y="3" rx="1.5"/><rect width="7" height="7" x="14" y="3" rx="1.5"/><rect width="7" height="7" x="14" y="14" rx="1.5"/><rect width="7" height="7" x="3" y="14" rx="1.5"/>',
 workspace:'<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/>',
 pr:'<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M6 9v12"/>',
 merge:'<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>',
 activity:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
 factory:'<path d="M2 20V9l6 4V9l6 4V4h8v16z"/><path d="M6 17h2"/><path d="M12 17h2"/><path d="M18 17h0"/>',
 gauge:'<path d="M12 14l4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
 commit:'<circle cx="12" cy="12" r="3"/><path d="M3 12h6"/><path d="M15 12h6"/>',
 compass:'<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36z"/>',
 book:'<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
 help:'<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
 settings:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
 moon:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
 type:'<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
 search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>', plus:'<path d="M5 12h14"/><path d="M12 5v14"/>', minus:'<path d="M5 12h14"/>',
 trash:'<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
 x:'<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
 edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
 check:'<path d="M20 6 9 17l-5-5"/>',
 right:'<path d="m9 18 6-6-6-6"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 left:'<path d="m15 18-6-6 6-6"/>',
 up:'<path d="m18 15-6-6-6 6"/>',
 external:'<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
 more:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
 refresh:'<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
 play:'<polygon points="6 3 20 12 6 21 6 3"/>',
 pause:'<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
 stop:'<rect width="14" height="14" x="5" y="5" rx="2"/>',
 wrench:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
 cycle:'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
 star:'<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
 flame:'<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
 zap:'<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
 link:'<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
 eye:'<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
 "eye-off":'<path d="M10.7 5.1A10.7 10.7 0 0 1 12 5c7 0 10 7 10 7a13.2 13.2 0 0 1-1.7 2.7"/><path d="M6.6 6.6A13.5 13.5 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m2 2 20 20"/>',
 bulb:'<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
 message:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M13 8H7"/><path d="M17 12H7"/>',
 scan:'<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/><path d="m16 16-1.9-1.9"/>',
 rocket:'<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
 cap:'<path d="M21.42 10.92a1 1 0 0 0-.02-1.84L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.83l8.57 3.91a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
 github:'<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/>',
 back:'<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
 arrow:'<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
 send:'<path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4z"/>',
 alert:'<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
 trophy:'<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
 clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
 gem:'<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>',
 folder:'<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
 copy:'<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
 sparkles:'<path d="M9.94 14.5A2 2 0 0 0 8.5 13.06L2.36 11.48a.5.5 0 0 1 0-.96L8.5 8.94A2 2 0 0 0 9.94 7.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 7.5A2 2 0 0 0 15.5 8.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 13.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/>',
 terminal:'<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
 shield:'<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
 layers:'<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
 user:'<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
 inbox:'<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
 file:'<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 13H8"/><path d="M16 17H8"/><path d="M16 13h-2"/>',
 receipt:'<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
 record:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4" fill="currentColor"/>',
 download:'<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
 gamepad:'<line x1="6" x2="10" y1="11" y2="11"/><line x1="8" x2="8" y1="9" y2="13"/><line x1="15" x2="15.01" y1="12" y2="12"/><line x1="18" x2="18.01" y1="10" y2="10"/><path d="M17.32 5H6.68a4 4 0 0 0-3.98 3.59C2.6 9.42 2 14.46 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.41-1.41A2 2 0 0 1 9.83 16h4.34a2 2 0 0 1 1.41.59L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.55-.6-6.58-.69-7.26A4 4 0 0 0 17.32 5z"/>',
 camera:'<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
 share:'<path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
 printer:'<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
 volume:'<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.8"/>',
 volumeOff:'<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>',
 scissors:'<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>'
};
const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||ICONS.sparkles}</svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plural=(n,word,many=word+'s')=>`${n} ${n===1?word:many}`;
const app=document.querySelector('#app'),modal=document.querySelector('#modal');
const reducedMotion=()=>state.settings?.reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;
const pageStyle=()=>window.warpspeedStyle?.get()||'normal';
const styleMenu=createStyleMenu({getStyle:pageStyle,setStyle:style=>setStyle(style),reducedMotion});
// Record is orbit's Record, an action and not a style, so it films the page in whichever style is on. Its menu films
// this page with its script from page-scripts.js, or the overview of every page; the voice is the local one. Loaded
// softly, so a checkout without npm install still opens, with no Record button.
let pageRecord=null,recordWhat='page',filming={available:false,busy:false,recording:false};
const recordButton=()=>{const say=filming.busy?'Getting the voice ready':'Record a narrated video';
 return `<button type="button" class="icon-button page-record${filming.busy?' busy':''}" id="page-record" data-do="pageRecord" data-record-hide data-shot-hide aria-haspopup="menu" aria-controls="record-menu" aria-expanded="${recordMenu.isOpen()}" ${filming.available?'':'hidden'} aria-label="${say}" title="${say}">${icon('record')}</button>`;};
// The script is read once, as a recording starts, so the overview is chosen just for that one start.
const journeyTab=()=>ui.page==='workspace'&&ui.tab==='live';
const recordScript=()=>recordWhat==='overview'?overviewScript(ui.page):PAGE_SCRIPTS[journeyTab()?'journey':ui.page]||null;
const recordMenu=createRecordMenu({reducedMotion,icons:{page:`<span class="sm-icon" aria-hidden="true">${icon('record')}</span>`,overview:`<span class="sm-icon" aria-hidden="true">${icon('grid')}</span>`},
 onPick:async what=>{if(what==='page'&&journeyTab())await journeyRecordPick();recordWhat=what;pageRecord?.start();recordWhat='page';}});
/* PR Journey films one PR end to end: a landed one first, so the orb runs from Issue to Land, with the fewest repair
   rounds, so the timeline stays short. Among those it prefers one with failures by round to show, and waits for its
   timeline and failures to load, since Record reads its script once, as it starts. */
async function journeyRecordPick(){
 const wait=async(test,ms)=>{const end=Date.now()+ms;while(!test()&&Date.now()<end)await new Promise(ok=>setTimeout(ok,150));};
 const rounds=e=>roundCount(prStarts(e.pr,null)),done=e=>Number(landed(e.pr));
 const ranked=(jlLiveNow()||[]).filter(e=>!e.issue&&e.pr&&rounds(e)>0).sort((a,b)=>done(b)-done(a)||rounds(a)-rounds(b)||Date.parse(b.pr.updatedAt||0)-Date.parse(a.pr.updatedAt||0));
 if(!ranked.length)return;
 const best=ranked.filter(e=>done(e)===done(ranked[0])&&rounds(e)===rounds(ranked[0])).slice(0,4);
 best.forEach(e=>findingsFor(e.pr));
 await wait(()=>best.every(e=>!findingsCache.get(e.pr.id)?.loading),10000);
 const fails=e=>findingsCache.get(e.pr.id)?.data?.rounds?.some(r=>r.findings.length),pick=best.find(fails)||best[0];
 if(jl.livePr!==pick.pr.id){jl.livePr=pick.pr.id;ui.focus=null;writeRoute(true);journeyRerender();}
 await wait(()=>document.querySelector('#journey-live .jl-tl[data-tl-id]')&&(!fails(pick)||document.querySelector('#journey-live .fr')),10000);
}
import('orbit/record').then(({startRecord})=>{pageRecord=startRecord({script:recordScript,intro:INTRO,button:false,
 onChange:now=>{filming=now;document.querySelector('.page-record')?.replaceWith(Object.assign(document.createElement('template'),{innerHTML:recordButton()}).content);},
 voice:async text=>{const r=await fetch('/api/cat/say',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text})});return r.ok?r.arrayBuffer():null;},
 headings:'#main h1,#main h3',sectionOf:h=>h.closest('section')||h.closest('.page-header,header')||h,
 onMessage:(m,tone)=>toast(m,tone==='error'?'error':'default')});}).catch(()=>{});
startHalloween({reducedMotion,active:()=>pageStyle()==='halloween'});
// orbit dresses the marked header parts while Crayon is on and takes them away when another style is chosen.
let crayon=null;
const syncCrayon=()=>{const on=pageStyle()==='crayon';
 if(on&&!crayon)crayon=startCrayon({reducedMotion,anchor:()=>document.querySelector('[data-wordmark]')});
 else if(!on&&crayon){crayon.stop();crayon=null;}};
window.warpspeedCrayon={fly:force=>crayon?.fly(force)??false,flights:()=>crayon?.flights()??0};
syncCrayon();new MutationObserver(syncCrayon).observe(document.documentElement,{attributes:true,attributeFilter:['data-style']});
// The cat comes out while the shown PR's Goal waits on GitHub, and leaves when an agent works on it again.
// The cat is orbit's Whiskers with Warp Speed's pages, jokes and game; the game is imported softly, so a server
// started before cat-game.js existed still brings the cat out.
Promise.all([import('orbit/whiskers'),import('./cat-game.js').catch(()=>null)]).then(([m,game])=>m.startWhiskers({...CAT_OPTIONS,game,reducedMotion,show:()=>pageStyle()==='game',music,
 // The game's Goon King: the newest repair round that had findings, named after what found most of them.
 boss:id=>{const rounds=findingsCache.get(id)?.data?.rounds||[],r=[...rounds].reverse().find(r=>r.findings?.length);if(!r)return null;
  const by=new Map();for(const f of r.findings)by.set(f.source,(by.get(f.source)||0)+1);const top=[...by].sort((a,b)=>b[1]-a[1])[0][0];
  return {name:{advisor:'PR Advisor',rabbit:'CodeRabbit',ci:'CI',images:'Images',e2e:'E2E'}[top]||top,titles:r.findings.map(f=>f.title).filter(Boolean),all:rounds.flatMap(x=>(x.findings||[]).map(f=>f.title)).filter(Boolean)};},
 home:id=>{if(String(id).startsWith('rj:'))return null;const p=state.runs.find(r=>r.status==='running'&&!sideRun(r)&&r.prIds?.includes(id))?.phase||'';return /E2E/.test(p)?JS.e2e:JS.ci;},
 line:id=>{if(String(id).startsWith('rj:')){const u=rjEntry(id.slice(3))?.url,r=u&&state.runs.find(r=>r.status==='running'&&r.kind==='review'&&(r.reviewUrls||[]).includes(u));return r?.phase?{phase:r.phase}:null;}const r=state.runs.find(r=>r.status==='running'&&!sideRun(r)&&r.prIds?.includes(id));return r&&/^Waiting for /.test(r.phase||'')?{phase:r.phase,round:r.goal?.round,max:r.goal?.max}:null;},
 // The line the PR reads in Live: what its running agent is doing, else the PR row's status.
 read:id=>{if(String(id).startsWith('rj:')){const e=rjEntry(id.slice(3));return e?`${e.badge||`#${e.num}`} ${document.querySelector(`[data-rj="${CSS.escape(id.slice(3))}"] .jl-caption h3`)?.textContent||''}`.trim():'';}const r=state.runs.find(r=>r.status==='running'&&!sideRun(r)&&r.prIds?.includes(id)),pr=state.prs.find(p=>p.id===id);return r?.phase||(pr?statusLine(pr):'');}}),()=>{});
// Background music for the page style (music.js). Made once here, outside render(): shell() only draws its button
// from the engine's state, and the engine repaints that button in place. The receipt machine shares its AudioContext.
const audioContext=sharedContext(window);
const music=pageMusic(window,{makeContext:audioContext,storage:(()=>{try{return localStorage;}catch{return null;}})(),
 hidden:()=>document.hidden,theme:pageStyle(),onChange:()=>paintMusicButton(document.getElementById('music-toggle'),music,{still:reducedMotion()})});
for(const type of ['pointerdown','keydown'])document.addEventListener(type,e=>{if(!e.target.closest?.('#music-toggle'))music.gesture();},{capture:true,passive:true});
document.addEventListener('visibilitychange',()=>music.visibility());
// Local activity is polled only while the tab is visible, so a returning tab re-reads it at once.
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&['guide','workspace'].includes(ui.page))loadLiveActivity(true);});
window.warpspeedMusic={debug:()=>music.debug()};

function relative(value){
 if(!value)return 'never';
 const seconds=Math.max(0,Math.floor((Date.now()-new Date(value))/1000));
 return seconds<60?'just now':seconds<3600?`${Math.floor(seconds/60)}m ago`:seconds<86400?`${Math.floor(seconds/3600)}h ago`:seconds<86400*7?`${Math.floor(seconds/86400)}d ago`:new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric'});
}
const clock=v=>new Date(v).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
/* GitHub's API budget as a meter in the header: two rings, GraphQL outside and REST inside, coloured by how much is
   left, with the tighter bucket's count and its reset. While sync is paused the meter says why and counts down. */
const until=v=>{const m=Math.max(0,Math.ceil((Date.parse(v)-Date.now())/60000));return m>=60?`${Math.floor(m/60)}h ${m%60}m`:`${m}m`;};
const meterTone=f=>f<=0?'ruby':f<0.1?'topaz':f<0.5?'sapphire':'emerald';
function apiRing(b,r){
 const c=2*Math.PI*r,f=Math.max(0,Math.min(1,b.remaining/b.limit));
 return `<circle class="api-ring-track" r="${r}" cx="12" cy="12"/><circle class="api-ring-fill tone-${meterTone(f)}" r="${r}" cx="12" cy="12" stroke-dasharray="${(c*f).toFixed(2)} ${c.toFixed(2)}"/>`;
}
// Halloween's meter: a jack-o'-lantern that holds what is left of the budget, filled from the bottom.
const PUMPKIN='M12 7c-1.2-.9-3.3-1-4.9-.2C4.5 8 3.5 10.6 3.8 13.6c.3 3.4 2.6 5.9 5.4 5.9.9 0 1.9-.3 2.8-.8.9.5 1.9.8 2.8.8 2.8 0 5.1-2.5 5.4-5.9.3-3-.7-5.6-3.3-6.8-1.6-.8-3.7-.7-4.9.2z';
function apiPumpkin(f,pause){
 const top=6.3,bottom=19.6,y=(bottom-(bottom-top)*f).toFixed(2);
 return `<svg class="api-pumpkin${pause?' paused':''}" viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="api-pumpkin-level"><rect x="0" y="${y}" width="24" height="24"/></clipPath></defs>
  <path class="pk-stem" d="M12 6.8c-.2-1.6.3-2.9 1.9-3.5"/><path class="pk-shell" d="${PUMPKIN}"/><path class="pk-fill" d="${PUMPKIN}" clip-path="url(#api-pumpkin-level)"/>
  <path class="pk-rib" d="M9.3 7.4c-1.4 3.1-1.4 8.1 0 11.6M14.7 7.4c1.4 3.1 1.4 8.1 0 11.6"/>
  <path class="pk-face" d="M8.2 11.6l1.7-1.8 1.1 2.3zM15.8 11.6l-1.7-1.8-1.1 2.3zM8.3 14.5c1.1 1.3 2.3 1.9 3.7 1.9s2.6-.6 3.7-1.9l-1.3.3-.8.9-.8-.7-.8.9-.8-.9-.8.7-.8-.9z"/></svg>`;
}
function apiBudget(){
 const pause=state.syncStatus?.kind==='rate-limit'&&Date.parse(state.syncStatus.retryAt)>Date.now()?state.syncStatus:null;
 const buckets=(state.rateLimit?.buckets||[]).filter(b=>b.id!=='search'),gql=buckets.find(b=>b.id==='graphql'),rest=buckets.find(b=>b.id==='core');
 const k=state.rateLimit?.warpspeed,most=(label,n,top)=>n&&top?.length?`Warp Speed's ${label} calls in the last hour: ${n.toLocaleString()}. Most: ${top.slice(0,4).map(t=>`${t.shape} ${t.count}`).join(', ')}`:'';
 const tip=[...buckets.map(b=>`${b.name}: ${b.remaining.toLocaleString()} of ${b.limit.toLocaleString()} left${b.resetAt?`, resets ${clock(b.resetAt)}`:''}`),most('GraphQL',k?.graphql,k?.graphqlTop),most('REST',k?.rest,k?.top),pause?.message||'',state.rateLimit?.at?`Read ${relative(state.rateLimit.at)}.`:''].filter(Boolean).join('\n');
 if(!buckets.length&&!pause)return '';
 const low=[...buckets].sort((a,b)=>a.remaining/a.limit-b.remaining/b.limit)[0];
 const tone=pause?'ruby':meterTone(low.remaining/low.limit);
 const left=pause?0:Math.max(0,Math.min(1,low.remaining/low.limit));
 const rings=`<svg class="api-rings${pause?' paused':''}" viewBox="0 0 24 24" aria-hidden="true">${gql?apiRing(gql,10):''}${rest?apiRing(rest,6):''}</svg>${apiPumpkin(left,pause)}`;
 const body=pause?`<span class="api-meter-main"><b>${pause.limit==='secondary'?'Busy limit':`${esc(pause.bucket||'API')} limit`}</b><small>sync paused</small></span><span class="api-meter-sep"></span><span class="api-meter-reset">${icon('clock')}resumes in ${esc(until(pause.retryAt))}</span>`
  :`<span class="api-meter-main"><b>${low.remaining.toLocaleString()}</b><small>GitHub calls left</small></span>${low.resetAt?`<span class="api-meter-sep"></span><span class="api-meter-reset">${icon('clock')}${esc(clock(low.resetAt))}</span>`:''}`;
 return `<span class="api-meter tone-${tone}" role="status" title="${esc(tip)}" aria-label="${esc(tip.replace(/\n/g,'. '))}">${rings}${body}</span>`;
}
function exactTime(value){return value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Time unavailable';}
function duration(start,end){
 if(!start)return '';
 const s=Math.max(0,Math.round((new Date(end||Date.now())-new Date(start))/1000));
 return s<60?`${s}s`:s<3600?`${Math.floor(s/60)}m ${s%60}s`:`${Math.floor(s/3600)}h ${Math.floor(s%3600/60)}m`;
}
function dayLabel(value){
 const d=new Date(value),today=new Date();const start=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();
 const diff=(start(today)-start(d))/86400000;
 return diff===0?'Today':diff===1?'Yesterday':d.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
}

// Gem tones: amethyst = in motion, emerald = done, topaz = needs attention, ruby = broken, sapphire = info.
const TONES={green:'emerald',amber:'topaz',purple:'amethyst',muted:'muted',red:'ruby',blue:'sapphire'};
function badge(text,tone='muted'){return `<span class="badge tone-${TONES[tone]||tone}"><i aria-hidden="true"></i>${esc(text)}</span>`;}
function gemDot(tone,extra=''){return `<span class="gem-dot tone-${TONES[tone]||tone} ${extra}" aria-hidden="true"></span>`;}

/* ───────────────────────── Domain vocabulary ───────────────────────── */

const ACTIONS={
 status:{label:'Reload',icon:'scan',desc:'Read live checks, reviews and blockers.',readOnly:true},
 repair:{label:'Repair',icon:'wrench',desc:'Takes each PR to ready for review: every station green.'},
 // Repair on a PR runs as the per-PR loop, whose runs are named goal; earlier runs keep that name.
 goal:{label:'Repair',icon:'wrench',desc:'Repair the PR until it is ready for review.'},
 autopilot:{label:'Autopilot',icon:'zap',desc:'Take one PR through review, repair and checks, and land it only if you allow.'},
 chain:{label:'Chain',icon:'link',desc:'Work through dependent PRs in parent-to-child order.'},
 review:{label:'Review PRs',icon:'eye',desc:'Review pasted PRs with the project’s own review skills. Drafts only unless posting is allowed.',readOnly:true},
 decide:{label:'Decide',icon:'compass',desc:'For a PR that has stopped making progress: read its whole history, name what holds it, and choose one next move with the findings a reviewer needs. Read-only.',readOnly:true},
 nudge:{label:'Shepherd',icon:'shield',desc:'Read a stalled PR\u2019s checks, job logs and reviews, and start a Repair agent with a grounded direction.',readOnly:true},
 explain:{label:'Explain',icon:'message',desc:'A plain-language summary of what each PR changes and why it matters.',readOnly:true},
 testing:{label:'Before and after',icon:'camera',desc:'Run the scenario the PR changes on its base and on its head, and save the pictures and a comment in its Testing lane. Warp Speed posts the comment on the PR once the test of its head finishes. The PR’s code is not changed.'},
 evidence:{label:'Gather evidence',icon:'scan',desc:'Run the live checks a reviewer or review gate asked for on this machine, start the repository’s own workflows for other platforms, and post the results on the PR. The PR’s code is not changed.'},
 topup:{label:'Top up',icon:'plus',desc:'Triage each project, then launch one agent per available issue until its free slots are used.'},
 learn:{label:'Learn',icon:'bulb',desc:'Improve project guidance from PR outcomes. The PRs themselves are not changed.',readOnly:true},
 launch:{label:'Launch',icon:'rocket',desc:'Repair the queue first, then implement eligible issues within each project’s limit.'},
 train:{label:'Train',icon:'cap',desc:'One full Repair → Learn → Launch cycle.'},
 bootstrap:{label:'Add project',icon:'plus',desc:'Read the repository’s policies and set up its project skills.'},
 discover:{label:'Triage',icon:'search',desc:'Check open issues for work you can take. Read-only.'},
 review:{label:'Local review',icon:'eye'},deep:{label:'Deep review',icon:'sparkles'},fix:{label:'Local repair',icon:'wrench'}
};
const PR_ACTIONS=['repair','testing','explain'];
const DOCK_LABEL={testing:'Test'};
const RUN_STATUS={running:['Running','amethyst'],completed:['Finished','emerald'],failed:['Failed','ruby'],stopped:['Stopped','muted'],interrupted:['Interrupted','topaz'],blocked:['Blocked','topaz'],queued:['Queued','muted'],skipped:['Skipped','muted']};
const runStatus=s=>RUN_STATUS[s]||[String(s||'Unknown'),'muted'];
const runState=run=>{if(run.quotaHold)return ['Budget paused','topaz'];const b=runBlock(run);return b?[b.access?'Blocked · access':'Blocked','topaz']:runStatus(run.status);};

const projectArtwork={
 'kubernetes-sigs/gateway-api':'https://raw.githubusercontent.com/kubernetes-sigs/gateway-api/main/site/static/images/logo/logo.svg',
 'apache/airflow':'https://apache.org/logos/res/airflow/default.png',
 'apache/hadoop':'https://apache.org/logos/res/hadoop/hadoop.png',
 'apache/spark':'https://apache.org/logos/res/spark/spark.png',
 'apache/superset':'https://apache.org/logos/res/superset/default.png',
 'pytorch/pytorch':'https://raw.githubusercontent.com/pytorch/pytorch/main/docs/source/_static/img/pytorch-logo-flame.svg',
 'openclaw/clawhub':'https://raw.githubusercontent.com/openclaw/clawhub/main/public/og-logo.png',
 'openclaw/openclaw':'https://raw.githubusercontent.com/openclaw/openclaw/main/ui/public/favicon.svg',
 'nousresearch/hermes-agent':'https://raw.githubusercontent.com/NousResearch/hermes-agent/main/website/static/img/logo.png',
 'ukgovernmentbeis/inspect_ai':'https://raw.githubusercontent.com/UKGovernmentBEIS/inspect_ai/main/docs/images/aisi-logo.svg',
 'ukgovernmentbeis/inspect_evals':'https://raw.githubusercontent.com/UKGovernmentBEIS/inspect_evals/HEAD/docs/images/inspect-evals-logo.png',
 'leaflet/leaflet':'https://avatars.githubusercontent.com/u/2854298?v=4',
 'nvidia/skillevaluator':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'nvidia-nemo/switchyard':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'schedmd/slurm':'https://raw.githubusercontent.com/SchedMD/slurm/HEAD/doc/html/slurm_logo.png',
 'meridianlabs-ai/ts-mono':'https://avatars.githubusercontent.com/u/196480008?v=4',
 'meridianlabs-ai/inspect_petri':'https://raw.githubusercontent.com/meridianlabs-ai/inspect_petri/main/docs/images/petri.svg',
 'nvidia-ai-blueprints/aiq':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'nvidia/nemo-agent-toolkit':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'nvidia/megatron-lm':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'nvidia/nemoclaw':'https://raw.githubusercontent.com/NVIDIA/NemoClaw/main/fern/assets/NVIDIA_symbol.svg',
 'nvidia/skillspector':'https://avatars.githubusercontent.com/u/1728152?v=4',
 'ai-cli/ai-pim-utils':'https://avatars.githubusercontent.com/u/1728152?v=4'
};
function hue(text){let h=0;for(const c of String(text))h=(h*31+c.charCodeAt(0))%360;return h;}
function projectLogo(p,size='md'){
 const src=projectArtwork[p.repo.toLowerCase()];
 const fallback=`<span class="logo-fallback" style="--hue:${hue(p.repo)}" ${src?'hidden':''}>${esc(p.name.slice(0,1).toUpperCase())}</span>`;
 return `<span class="logo logo-${size}">${src?`<img class="project-logo" src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}${fallback}</span>`;
}
document.addEventListener('error',e=>{if(e.target.matches?.('.project-logo')){e.target.hidden=true;e.target.nextElementSibling.hidden=false;}},true);

/* ───────────────────────── State ───────────────────────── */

let state={projects:[],prs:[],runs:[],batches:[],events:[],settings:{},celebrations:[],capabilities:{}};
let loaded=false,connections={};
const ui={
 page:'projects',projectId:'all',tab:'prs',receiptRange:'week',
 projectSort:localStorage.getItem('warpspeed-project-sort')||'merged',
 nudgePeriod:localStorage.getItem('warpspeed-nudge-period')||'week',
 hiddenProjects:new Set((()=>{try{return JSON.parse(localStorage.getItem('warpspeed-hidden-projects')||'[]');}catch{return [];}})()),showHidden:false,
 overnightRange:(()=>{try{return localStorage.getItem('warpspeed-overnight-range')||'night';}catch{return 'night';}})(),
 onboardingRepository:'',onboardingError:'',onboardingRunId:'',
 prFilter:'open',assignedFilter:'all',closedWeeks:1,selectedPRs:[],readyOpen:new Set(),historyLoading:false,historyError:'',
 batch:{command:'repair',mode:'selected',ids:new Set(),publish:false,next:true},
 prState:'open',prQuery:'',prNeedsYou:false,prQuiet:false,prLimit:30,bulkPRs:[],bulkFix:'goal',bulkMode:'parallel',queueSeen:'',
 activityLimit:25,factoryDays:28,
 skillDocs:null,skillGroup:'',skillQuery:'',skillDocId:'',skillDoc:null,skillError:'',skillLimit:150,
 settingsNote:''
};
const issueSelections=new Map(),expandedIssueRuns=new Set(),olderIssueRuns=new Set(),retryPicks=new Set(),reviewRoundsOpen=new Set(),expandedRuns=new Set(),expandedBatchRows=new Set(),journeySelection=new Map();
const detailsState=new Map();
const evidenceCache=new Map(),readinessCache=new Map();
let modalRender=null,ctxView=null;

// Reuse time-dependent reads within one synchronous render.
let renderReads=null;
function withRenderReads(read){
 if(renderReads)return read();
 renderReads={};
 try{return read();}finally{renderReads=null;}
}
const project=()=>state.projects.find(p=>p.id===ui.projectId);
const projectByRepo=repo=>projectLines.repoProject(repo,state.projects);
// The delta keeps unchanged lists and records by reference. New observations and optimistic runs replace their lists.
let projectLineIndex={},runCoverageIndex={};
function lineReads(){
 if(projectLineIndex.projects!==state.projects||projectLineIndex.prs!==state.prs){
  projectLineIndex={projects:state.projects,prs:state.prs,read:projectLines.indexProjectLines(state.projects,state.prs)};
 }
 return projectLineIndex.read;
}
const projectOf=pr=>lineReads().projectOf(pr);
const inProject=(pr,p)=>lineReads().inProject(pr,p);
const offLine=(pr,p)=>lineReads().offLine(pr,p);
function runsForPR(pr){
 if(runCoverageIndex.runs!==state.runs)runCoverageIndex={runs:state.runs,read:indexRunCoverage(state.runs)};
 return runCoverageIndex.read(pr);
}
// Projects on one repository share its contribution limit, so slots count every open PR in the repository.
const slotsUsed=p=>state.prs.filter(r=>r.state==='OPEN'&&projectLines.sameRepo(r.repo,p.repo)).length;
const slotPeers=p=>state.projects.filter(o=>o.id!==p.id&&projectLines.sameRepo(o.repo,p.repo)).map(o=>o.name);
const slotText=p=>`${slotsUsed(p)} of ${p.contributionLimit} slots used${slotPeers(p).length?`, shared with ${nameList(slotPeers(p))}`:''}`;
const projectNameByRepo=repo=>projectByRepo(repo)?.name||String(repo||'').split('/').pop();
const projectPRs=p=>state.prs.filter(pr=>inProject(pr,p));
const byUpdated=(a,b)=>String(b.updatedAt||b.observedAt||'').localeCompare(String(a.updatedAt||a.observedAt||''));
const openPRs=p=>projectPRs(p).filter(pr=>pr.state==='OPEN').sort(byUpdated);
// Only what Shepherd hands you: a PR it escalated, or a wait it says is yours (a reply an agent may not write, a human
// declaration). Repairs, reruns and conflicts are Shepherd's; approvals and reruns only maintainers give are theirs.
const needsYou=pr=>pr.state==='OPEN'&&!isRunningPR(pr)&&(state.monitor?.prs?.[pr.id]?.state==='needs-you'||shepherdOwner(pr)==='you');
// Mirrors the server: one write agent per repository, at most maxAgents() at once, set in Settings.
const homePath=p=>String(p||'').replace(/^\/(?:Users|home)\/[^/]+(?=\/|$)/,'~');
// A path under the worktree folder reads relative to it; others start at ~.
const shortPath=p=>{const root=String(state.settings.worktreeRoot||'').replace(/\/+$/,'');return root&&String(p).startsWith(root+'/')?String(p).slice(root.length+1):homePath(p);};
/* Each project's checkout, the source every worktree branches from, and whether its folders sit where they belong:
   <owner>/<repo>/checkout with each worktree beside it. Tidy moves the ones that do not; git stays linked. */
let tidyAsked=false;
const tidyCount=p=>(p.main?1:0)+(p.moves?.length||0);
function tidyStatus(p){
 if(p.error)return {text:`Could not read it: ${p.error}`,tone:'warn'};
 const n=tidyCount(p),kept=(p.kept||[]).filter(k=>!/gone/i.test(k.reason));
 if(!n)return {text:kept.length?kept[0].reason:'In place',tone:kept.length?'warn':'ok'};
 const parts=[p.main?`checkout moves to ${shortPath(p.main.to)}`:'',p.moves.length?`${plural(p.moves.length,'worktree')} ${p.moves.length===1?'moves':'move'} next to it`:''].filter(Boolean).join(', ');
 return p.busy?{text:`Waits for the run working here. Then ${parts}.`,tone:'muted'}:{text:`${parts[0].toUpperCase()+parts.slice(1)}.`,tone:'todo'};
}
function projectFolders(){
 const dirs=state.settings.workspaces||{};if(!Object.keys(dirs).length)return '';
 if(!tidyAsked){tidyAsked=true;api('/api/tidy').then(r=>{ui.tidy={...ui.tidy,plans:r.plans};renderSoon();},e=>{ui.tidy={...ui.tidy,error:e.message};renderSoon();});}
 const t=ui.tidy||{},plans=new Map((t.plans||[]).map(p=>[p.repo,p]));
 const ready=(t.plans||[]).filter(p=>tidyCount(p)&&!p.busy&&!p.error),folders=ready.reduce((n,p)=>n+tidyCount(p),0);
 // Only a project that needs something is listed; one in place is just counted.
 const rows=Object.keys(dirs).sort().map(repo=>({repo,p:plans.get(repo)})).filter(({p})=>p&&(tidyCount(p)||p.busy||p.error)).map(({repo,p})=>{
  const st=tidyStatus(p);
  return `<li><strong>${esc(repo)}</strong><span class="folder-status ${st.tone}">${esc(st.text)}</span></li>`;}).join('');
 const n=Object.keys(dirs).length;
 const summary=!t.plans?t.error?`Could not check the folders: ${t.error}`:'Checking…':ready.length?`${plural(ready.length,'project')} of ${n} ${ready.length===1?'is':'are'} out of place. Tidy moves ${plural(folders,'folder')} and keeps git linked.`:`All ${plural(n,'project')} in place.`;
 return `<div class="project-folders">
  <div class="setting-row"><span><strong>Project folders</strong><small>${esc(summary)}</small></span>${ready.length?`<button type="button" class="button ${t.confirming?'primary':'ghost'}" data-do="tidyRun" ${t.busy?'disabled':''}>${icon('folder')}${t.busy?'Moving folders…':t.confirming?`Confirm: move ${plural(folders,'folder')}`:'Tidy folders'}</button>`:''}</div>
  ${t.confirming?`<p class="hint folder-confirm">Click again to move them. Close editors and terminals open in these folders first.</p>`:''}
  ${rows?`<ul class="folder-list">${rows}</ul>`:''}
  ${diskMap()}
 </div>`;
}
/* Project storage opens as an Orbit usage bar. The detailed folder map stays available in Breakdown. */
let diskAsked=0,diskTimer=null,diskScanned=false;
function askDisk(refresh){
 api(`/api/disk${refresh?'?refresh':''}`).then(r=>{ui.disk=r;renderSoon();clearTimeout(diskTimer);if(r.busy)diskTimer=setTimeout(()=>askDisk(),15000);},e=>{ui.disk={error:e.message};renderSoon();});
}
const DISK_W=300,DISK_H=150,DISK_HEAD=9,diskTotal=p=>p.checkout+p.active+p.older;
/* What a folder's color says: an open PR's, one an agent works in, a closed or merged PR's, a leftover (an older copy
   of an open PR, or no PR at all), or the main checkout every PR folder is made from, which is never deleted. */
const DISK_KIND={open:['Open PR','var(--amethyst)'],busy:['Agent working','var(--emerald)'],closed:['Closed PR','var(--topaz)'],leftover:['Leftover','var(--muted)'],clone:['Main checkout','var(--sapphire)']};
const diskGone=k=>k==='closed'||k==='leftover';
const DISK_WHY={MERGED:'PR merged',CLOSED:'PR closed',COPY:'An older copy of an open PR',LANDED:'No PR, and its commits are on the default branch',IDLE:'No PR'};
const diskPos=(x,y,w,h)=>`left:${x/DISK_W*100}%;top:${y/DISK_H*100}%;width:${w/DISK_W*100}%;height:${h/DISK_H*100}%`;
const diskWhen=d=>d.busy?'measuring now':`measured ${relative(d.at)}`;
/* One map of everything: a box per project, sized by what it takes, with a tile inside for each of its folders,
   colored by whether it is in use or old. Old ones are selected by clicking them, then deleted one at a time. */
function diskMap(){
 if(Date.now()-diskAsked>120000&&!ui.cleanup?.run){diskAsked=Date.now();askDisk();}
 const d=ui.disk||{},all=d.projects||[],c=ui.cleanup||{},breakdown=ui.diskView==='breakdown';
 if(!all.length||!all.every(p=>p.trees))return `<div class="disk-wrap"><p class="hint">${d.error?esc(`Could not measure disk use: ${d.error}`):'Measuring every folder. This takes a few minutes.'}</p></div>`;
 if(!c.offers&&!c.busy&&!diskScanned){diskScanned=true;setTimeout(()=>actions.cleanupScan(null,{pickNone:true}));}
 const offers=new Map((c.offers||[]).map(o=>[o.path,o])),old=c.offers||[],picked=c.picked||new Set(),run=c.run;
 const kindOf=t=>t.kind==='clone'||t.kind==='open'||t.kind==='busy'?t.kind:t.kind==='done'?'closed':'leftover';
 const total=all.reduce((n,p)=>n+diskTotal(p),0),cache=all.reduce((n,p)=>n+(p.cache||0),0);
 const folder=(t,x,y,w,h)=>{const k=t.small?(t.inUse?'open':t.lumpKind||'leftover'):kindOf(t),o=offers.get(t.path),on=picked.has(t.path),label=t.project?t.project:t.kind==='clone'?'Checkout':t.small?`${t.small} small`:t.number?`#${t.number}`:t.name;
  const paths=t.small?t.paths.filter(x=>offers.has(x)):o?[t.path]:[],sel=paths.length&&paths.every(x=>picked.has(x)),can=paths.length&&!run;
  const why=t.small?`${t.project?`${t.name}: `:''}${t.small} ${t.project?'folders':'small folders'}, ${sizeText(t.bytes)}${paths.length?'. Click to select the ones that can go.':''}`:[`${t.name}: ${sizeText(t.bytes)}`,t.cache?`${sizeText(t.cache)} of it is build output and caches`:'',diskGone(k)?`${o?DISK_WHY[o.state]||DISK_KIND[k][0]:DISK_KIND[k][0]}. ${o?.keep?`${o.keep}, which is lost when deleted.`:o?'Nothing in it is lost when deleted.':c.offers?'Changed in the last two hours while an agent works in this project, so it is kept for now.':'Checking whether it can be deleted.'}`:k==='clone'?'Main checkout. Every PR folder is made from it, so it is never deleted.':DISK_KIND[k][0],can?(sel?'Click to unselect.':'Click to select.'):''].filter(Boolean).join('\n');
  return `<div class="disk-tile is-${k}${can?' can-pick':''}${sel?' is-picked':''}${diskGone(k)&&c.offers&&!paths.length?' is-waiting':''}${w>15&&h>10?'':' is-small'}" ${can?`data-do="diskPick" data-paths="${esc(paths.join('\n'))}" role="button" tabindex="0"`:''} title="${esc(why)}" style="${diskPos(x,y,w,h)};--c:${DISK_KIND[k][1]}"><span class="disk-face">${w>15&&h>10?`<b>${esc(label)}</b><small>${esc(sizeText(t.bytes))}</small>`:''}</span>${sel&&w>8&&h>8?`<i class="disk-check">${icon('check')}</i>`:''}</div>`;};
 const boxes=breakdown?treemap(all.map(p=>({...p,value:diskTotal(p)})),DISK_W,DISK_H).map(({x,y,w,h,item:p})=>{
  const head=`<span class="disk-group-head"><b>${esc(p.repo.split('/').pop())}</b><small>${esc(sizeText(p.value))}</small></span>`;
  const folders=[{path:p.repo,name:'checkout',kind:'clone',bytes:p.checkout},...p.trees].filter(t=>t.bytes>0);
  if(w<24||h<DISK_HEAD+8){const oldOnes=folders.filter(t=>t.kind!=='clone'&&diskGone(kindOf(t)));
   return folder({path:`${p.repo}#all`,name:p.repo,small:folders.length,paths:oldOnes.map(t=>t.path),inUse:oldOnes.reduce((n,t)=>n+t.bytes,0)<p.value/2,bytes:p.value,project:p.repo.split('/').pop()},x,y,w,h);}
  const big=folders.filter(t=>t.bytes>=p.value*0.02),small=folders.filter(t=>!big.includes(t));
  const lump=(list,inUse)=>list.length>1?[{path:`${p.repo}#small-${inUse}`,small:list.length,paths:list.map(t=>t.path),inUse,bytes:list.reduce((n,t)=>n+t.bytes,0)}]:list;
  const of=k=>small.filter(t=>t.kind!=='clone'&&kindOf(t)===k).map(t=>({...t,lumpKind:k}));
  const items=[...big,...lump(of('closed'),false).map(t=>({...t,lumpKind:'closed'})),...lump(of('leftover'),false).map(t=>({...t,lumpKind:'leftover'})),...lump(small.filter(t=>!diskGone(kindOf(t))),true)].map(t=>({...t,value:t.bytes}));
  const ix=x+1,iy=y+DISK_HEAD,iw=w-2,ih=h-DISK_HEAD-1;
  return `<div class="disk-group" style="${diskPos(x,y,w,h)}">${head}</div>${treemap(items,iw,ih).map(r=>folder(r.item,ix+r.x,iy+r.y,r.w,r.h)).join('')}`;
 }).join(''):'';
 const legend=`<ul class="disk-legend">${Object.entries(DISK_KIND).map(([,[l,col]])=>`<li style="--c:${col}"><i></i>${esc(l)}</li>`).join('')}</ul>`;
 const chosen=old.filter(o=>picked.has(o.path)),bytes=chosen.reduce((n,o)=>n+(o.bytes||0),0),lost=chosen.filter(o=>o.keep).length,all0=old.reduce((n,o)=>n+(o.bytes||0),0);
 const safe=old.filter(o=>!o.keep),freeable=safe.reduce((n,o)=>n+(o.bytes||0),0);
 const totals={closed:0,leftover:0};
 for(const p of all)for(const t of p.trees){const k=kindOf(t);if(diskGone(k))totals[k]+=t.bytes;}
 const usageRows=[{label:'In use',value:Math.max(0,total-totals.closed-totals.leftover),color:'var(--sapphire)'},{label:'Closed PRs',value:totals.closed,color:'var(--topaz)'},{label:'Leftovers',value:totals.leftover,color:'var(--muted)'}].filter(r=>r.value>0);
 const usage=breakdownStrip({rows:usageRows,format:sizeText});
 const tabs=`<div class="disk-tabs" role="group" aria-label="Storage view"><button type="button" data-do="diskView" data-view="overview" aria-pressed="${!breakdown}">Overview</button><button type="button" data-do="diskView" data-view="breakdown" aria-pressed="${breakdown}">Breakdown</button></div>`;
 const waiting=all.reduce((n,p)=>n+p.trees.filter(t=>diskGone(kindOf(t))&&!offers.has(t.path)).length,0);
 const act=run?'':c.busy==='scan'||!c.offers?`<span class="hint">Checking which folders can go…</span>`
  :old.length?`${chosen.length<old.length?`<button type="button" class="link-button" data-do="diskPickAll" data-on="1">Select all closed and leftover (${esc(sizeText(all0))})</button>`:''}${chosen.length?`<button type="button" class="link-button" data-do="diskPickAll">Clear</button>`:''}<button type="button" class="button primary danger" data-do="diskClean" ${chosen.length?'':'disabled'}>${icon('trash')}${!chosen.length?'Click folders to select them':c.confirming?`Confirm: delete ${plural(chosen.length,'folder')}`:`Delete ${plural(chosen.length,'folder')} · frees ${sizeText(bytes)}`}</button>`
  :'<span class="hint">No closed or leftover folders to delete.</span>';
 const summaryAct=run?'':c.busy==='scan'||!c.offers?'<span class="hint">Checking what can be freed…</span>':chosen.length?act:safe.length?`<button type="button" class="button primary" data-do="diskFree">${icon('trash')}${freeable?`Free up ${esc(sizeText(freeable))}`:`Clean up ${plural(safe.length,'folder')}`}</button>`:old.length?'<button type="button" class="button ghost" data-do="diskView" data-view="breakdown">Review folders</button>':'<span class="hint">No unused folders to clean up.</span>';
 const progress=run?`<div class="disk-progress"><div class="disk-progress-bar"><i style="width:${Math.round(100*run.done/Math.max(1,run.total))}%"></i></div><span>${run.done<run.total?`Deleting ${esc(run.current||'')} · ${run.done} of ${run.total}`:`Deleted ${plural(run.done-run.failed.length,'folder')}`} · ${esc(sizeText(run.freed))} freed${run.failed.length?` · ${plural(run.failed.length,'folder')} could not be deleted`:''}</span></div>`:'';
 const note=run?'':c.confirming?`Branches stay.${lost?` ${plural(lost,'selected folder has','selected folders have')} uncommitted changes or commits that are not pushed, and those are lost.`:''} Click again to delete.`
  :c.offers&&waiting?`${plural(waiting,'folder was','folders were')} changed in the last two hours while an agent works in ${waiting===1?'its':'their'} project, so ${waiting===1?'it is':'they are'} kept for now.`:'';
 return `<div class="disk-wrap">${fxCard({title:'Project storage',cls:'is-wide',
  head:`${fxNum(total/2**30,{dp:1,suf:' GB'})}<button type="button" class="button ghost small disk-refresh" data-do="diskRefresh" title="Measure again" aria-label="Measure storage again" ${d.busy?'disabled':''}>${icon('refresh')}</button>`,
  caption:`Across ${plural(all.length,'project')} · ${diskWhen(d)}`,
  chart:`${tabs}${breakdown?`<div class="disk-map">${boxes}</div>`:`<div class="disk-summary" style="${usageRows.map((r,i)=>`--pc-${i+1}:${r.color}`).join(';')}">${usage}</div>`}<div class="disk-foot">${breakdown?legend:`<span class="hint">${c.offers?`${freeable?`${esc(sizeText(freeable))} can be freed`:'No space ready to free'}${cache?` · ${esc(sizeText(cache))} in build output and caches`:''}`:''}</span>`}<div class="row-actions disk-actions">${breakdown?act:summaryAct}</div></div>${progress}${note?`<p class="hint disk-note">${c.confirming?icon('alert'):''}${esc(note)}</p>`:''}`})}</div>`;
}
// Drops deleted folders from the last measurement so the map matches what is on disk.
function diskForget(paths){
 const gone=new Set(paths);if(!ui.disk?.projects||!gone.size)return;
 ui.disk={...ui.disk,projects:ui.disk.projects.map(p=>{const out=(p.trees||[]).filter(t=>gone.has(t.path));if(!out.length)return p;
  const q={...p,trees:p.trees.filter(t=>!gone.has(t.path))};for(const t of out){const g=t.kind==='open'||t.kind==='busy'?'active':'older';q[g]-=t.bytes;q[`${g}Trees`]--;q.cache-=t.cache||0;}return q;})};
}
const sizeText=b=>b>=2**30?`${(b/2**30).toFixed(1)} GB`:`${Math.max(1,Math.round((b||0)/2**20))} MB`;
const maxAgents=()=>Number.isInteger(state.settings?.maxAgents)?state.settings.maxAgents:10;
// Herdr shows each Codex or Cursor run live in its own tab; it is a window onto runs, not a third agent.
let herdrInfo=null,herdrAsked=false;
function herdrRow(){
 if(!herdrAsked){herdrAsked=true;api('/api/herdr').then(x=>{herdrInfo=x;renderSoon();},()=>{herdrInfo={failed:true};renderSoon();});}
 const h=herdrInfo,on=state.settings?.herdr!==false,ready=h&&h.installed&&!h.failed;
 const why=!h?'Checking Herdr…':h.failed?'Could not check Herdr. Reload to try again.':!h.installed?'Herdr is not installed. Install it from herdr.dev, then reload this page.':!on?'Off. Runs do not open Herdr tabs.':
  `Each run opens a tab in its project's Herdr space that follows its log live and shows in Herdr's Agents list, then becomes a shell. ${h.open?`Herdr is open${h.tabs?` with ${plural(h.tabs,'run tab')}`:''}.`:'Herdr is closed, so runs start in background terminals you can attach to with hc attach.'}`;
 return `<div class="setting-row herdr-row"><span><strong>Watch runs in Herdr</strong><small>${esc(why)}</small></span><span class="herdr-actions"><button type="button" class="button ghost small" data-do="herdrOpen" ${ready?'':'disabled'}>Open Herdr</button><input type="checkbox" data-change="herdr" ${on?'checked':''} ${ready?'':'disabled'} aria-label="Watch runs in Herdr"></span></div>`;
}
const activeRuns=()=>renderReads?(renderReads.active||=state.runs.filter(r=>r.status==='running')):state.runs.filter(r=>r.status==='running');
const activeBatch=()=>(state.batches||[]).find(b=>b.status==='running');
// Mirrors the server: a project run holds only its projects that have not finished; All projects views are held while it runs.
const batchHolds=repos=>{const b=activeBatch();if(!b)return null;if(!repos)return b;const want=new Set(repos.map(r=>r.toLowerCase()));return b.projects?.some(i=>['queued','running'].includes(i.status)&&want.has(String(i.repo).toLowerCase()))?b:null;};
const viewRepos=()=>{const p=project();return p?[p.repo]:null;};
const runPRIds=r=>[r.prId,...(r.prIds||[])].filter(Boolean);
/* Mirrors the server: one write agent per PR; a write run without selected PRs holds its whole repository.
   Without prIds the check asks whether the repository is fully free (Launch, project-wide actions). */
function holdsWork(r,want,prIds,issueUrls,issueTask){
 if(r.readOnly||want&&!runRepos(r).some(x=>want.has(x.toLowerCase())))return false;
 return runHolds(r,prIds||[],issueUrls||[],issueTask||'');
}
function agentBlocker(repos=viewRepos(),prIds){
 if(batchHolds(repos))return 'This project is in the running multi-project run. Its actions unlock when its turn finishes.';
 const runs=activeRuns();
 if(runs.length>=maxAgents())return `${maxAgents()} agents are running, the most Warp Speed runs at once. Actions unlock when one finishes.`;
 const want=repos&&new Set(repos.map(r=>r.toLowerCase()));
 const r=runs.find(r=>holdsWork(r,want,prIds));
 if(!r)return '';
 const nums=[...new Set(runPRIds(r).map(id=>state.prs.find(p=>p.id===id)?.number).filter(Boolean))],issues=r.issueTask==='implement'?(r.issueUrls||[]).map(u=>'#'+String(u).split('/').pop()):[];
 const label=`${ACTIONS[runAction(r)]?.label||'An agent'}${nums.length?` on ${nums.map(n=>'#'+n).join(', ')}`:issues.length?` for ${issues.join(', ')}`:''} is running`;
 if(prIds?.length&&nums.length)return `${label}. Warp Speed runs one agent per PR, so actions on ${nums.length>1?'those PRs':'that PR'} unlock when it finishes. Other PRs can run now.`;
 const where=want?'':` in ${runRepos(r).map(projectNameByRepo).join(', ')}`;
 return `${label}${where}. ${nums.length||issues.length?'This action needs the whole repository':'It holds the whole repository'}, so it unlocks when that run finishes. Other projects can run now.`;
}
function busyRun(repos=viewRepos(),prIds){
 const want=repos&&new Set(repos.map(r=>r.toLowerCase()));
 return activeRuns().find(r=>holdsWork(r,want,prIds));
}
function busyShort(repos,prIds){
 if(batchHolds(repos))return 'Project run in progress';
 const r=busyRun(repos,prIds);
 if(!r)return `${maxAgents()} agents running`;
 const nums=[...new Set([r.prId,...(r.prIds||[])].map(id=>state.prs.find(p=>p.id===id)?.number).filter(Boolean))];
 return `${RUN_VERBS[runAction(r)]||'Working'}${nums.length?` ${nums.map(n=>'#'+n).join(', ')}`:''} · ${elapsed(r.startedAt)}`;
}
const isBusy=(repos,prIds)=>Boolean(agentBlocker(repos,prIds));
// Adding a project touches no tracked repository, so only the agent cap and another add hold it.
function onboardingBlocker(){
 const runs=activeRuns();
 if(runs.length>=maxAgents())return `${maxAgents()} agents are running, the most Warp Speed runs at once. Adding unlocks when one finishes.`;
 return runs.some(r=>r.action==='bootstrap')?'A project is being added. Add the next one when it finishes.':'';
}
// Issue Launches each work in their own worktree, so as on the server they clash only on the same issue.
function issueBlocker(repo,url,task='implement'){
 if(batchHolds([repo]))return 'This project is in the running multi-project run. Its actions unlock when its turn finishes.';
 const runs=activeRuns(),want=String(repo).toLowerCase();
 if(runs.length>=maxAgents())return `${maxAgents()} agents are running, the most Warp Speed runs at once. Actions unlock when one finishes.`;
 const r=runs.find(r=>holdsWork(r,new Set([want]),[],url?[url]:[],task));
 if(!r)return '';
 return r.issueTask==='implement'?'A launch for this issue is already running.':`${ACTIONS[runAction(r)]?.label||'An agent'} is running and holds the whole repository, so this unlocks when it finishes.`;
}
const busyText=(repos,prIds)=>agentBlocker(repos,prIds);
// Reviews are read-only in a scratch clone, so as on the server only the agent cap holds them back.
const reviewBlocker=()=>{const runs=activeRuns();if(runs.length<maxAgents())return null;
 const what=[...new Set(runs.map(r=>r.issueTask==='implement'?`launch #${(r.issueUrls||[]).map(u=>u.split('/').pop()).join(', #')}`:(ACTIONS[runAction(r)]?.label||'agent').toLowerCase()))];
 return {long:`${maxAgents()} agents are running (${what.join(', ')}), the most Warp Speed runs at once. Review unlocks when one finishes.`,short:`${maxAgents()} agents busy`};};
// Runs that never change the PR's code: they are not repair rounds and do not move its journey.
const sideRun=r=>Boolean(r.readOnly)||['testing','evidence'].includes(r.intent);
// Ready for review: every gate passed on this head, whether or not a reviewer has been asked yet.
const prReady=pr=>pr?.state==='OPEN'&&!pr.isDraft&&pr.readiness?.head===pr.headRefOid&&pr.readiness?.state==='handoff';
function runAction(run){return run.reviewTask?'review':run.intent==='explain'?'explain':run.intent==='decide'?'decide':run.intent==='evidence'?'evidence':run.intent==='testing'?'testing':run.issueTask==='discover'?'discover':['assess','implement'].includes(run.issueTask)?'launch':run.action;}
function runRepos(run){if(run.prId){const pr=state.prs.find(p=>p.id===run.prId);return pr?[pr.repo]:[];}return run.scope||[];}
function runProjects(run){
 if(run.prId)return [projectOf(state.prs.find(p=>p.id===run.prId))].filter(Boolean);
 if(run.projectIds?.length)return run.projectIds.map(id=>state.projects.find(p=>p.id===id)).filter(Boolean);
 return (run.scope||[]).map(projectByRepo).filter(Boolean);
}
const runInProject=(run,p)=>runProjects(run).some(x=>x.id===p.id);
function runScopeName(run){
 if(run.prId){const pr=state.prs.find(p=>p.id===run.prId);return pr?`${projectOf(pr)?.name||projectNameByRepo(pr.repo)} #${pr.number}`:'Pull request';}
 if(run.action==='bootstrap')return String(run.repository||run.command||'').replace(/^Warp Speed bootstrap /,'').replace('https://github.com/','').replace(/\/$/,'')+(run.branch?` ${run.branch}`:'');
 const names=run.projectIds?.length?run.projectIds.map(id=>state.projects.find(p=>p.id===id)?.name||id):(run.scope||[]).map(projectNameByRepo);
 const nums=(run.prIds||[]).map(id=>state.prs.find(x=>x.id===id)?.number).filter(Boolean);
 const prs=!run.prIds?.length?'':nums.length===run.prIds.length&&nums.length<=3?` ${nums.map(n=>'#'+n).join(', ')}`:` · ${plural(run.prIds.length,'PR')}`;
 return (names.length>2?`${names.length} projects`:names.join(', '))+prs;
}
const runTitle=run=>`${ACTIONS[runAction(run)]?.label||run.action} · ${runScopeName(run)}`;

/* ───────────────────────── Data ───────────────────────── */

async function api(path,data){
 if(path==='/api/commands'&&((data?.resumeRunId&&!state.capabilities?.issueRecovery)||(data?.intent==='explain'&&!state.capabilities?.explainPR)||(data?.intent==='decide'&&!state.capabilities?.decidePR)||(data?.intent==='testing'&&!state.capabilities?.beforeAfter)))throw new Error('Server update pending. Wait for the active run to finish before restarting Warp Speed.');
 const r=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 let json={};try{json=await r.json();}catch{}
 if(!r.ok)throw Object.assign(new Error(json.error||'Something went wrong.'),{data:json});
 return json;
}

// Errors that already existed when the page opened are history, not new failures.
const notified=new Set();let errorsInitialized=false;
function errorKeys(next){
 const keys=[];
 for(const b of next.batches||[])for(const item of b.projects||[])if(item.status==='failed'&&item.reason)keys.push([`b:${b.id}:${item.projectId}:${item.reason}`,`${item.name}: ${item.reason}`]);
 for(const r of next.runs||[])if(r.error&&!r.abandonedAt)keys.push([`r:${r.id}:${r.error}`,r.error]);
 for(const p of next.projects||[])if(p.error)keys.push([`p:${p.id}:${p.error}`,p.error,p.id]);
 return keys;
}
function notifyErrors(next){
 const keys=errorKeys(next);
 if(!errorsInitialized){errorsInitialized=true;keys.forEach(([k])=>notified.add(k));return;}
 const fresh=keys.filter(([k])=>!notified.has(k));
 fresh.forEach(([k])=>notified.add(k));
 const shown=fresh.filter(([,,pid])=>!pid||pid===ui.projectId);
 if(shown.length)toast(shown.length>1?`${shown.length} new problems. ${shown[0][1]}`:shown[0][1],'error');
}

/* After the first load the page asks only for what changed since the revision it holds; unchanged runs and PRs keep
   their objects, so the work cached against them stays. A server restart, or a change that cannot be merged, takes the
   full state again. */
let stateTag='',stateRev=null,stateEpoch='';
async function fetchState(){
 const since=loaded&&stateEpoch&&stateRev!==null?`?since=${stateRev}&epoch=${encodeURIComponent(stateEpoch)}`:'';
 const r=await fetch(`/api/state${since}`,{cache:'no-store',headers:!since&&stateTag&&loaded?{'If-None-Match':stateTag}:{}});
 if(r.status===304)return null;
 if(!r.ok)throw new Error('Something went wrong.');
 const next=await r.json();
 if(r.headers.get('X-State-Delta')){const merged=mergeState(state,next);if(merged){stateRev=next.rev;return merged;}stateRev=null;stateTag='';return fetchState();}
 stateTag=r.headers.get('ETag')||'';stateEpoch=r.headers.get('X-State-Epoch')||'';
 const rev=Number(r.headers.get('X-State-Rev'));stateRev=stateEpoch&&Number.isInteger(rev)?rev:null;
 return next;
}
async function load(background=false){
 let next;
 try{next=await fetchState();}
 catch{if(!background)toast('The local Warp Speed service is unavailable. Reconnect to resume.','error');return;}
 // A page that fails to draw is a Warp Speed bug, not a lost service, and says so.
 try{
  if(!next){if(!background)render();return;}
  next.batches||=[];
  notifyErrors(next);
  state=next;loaded=true;
  if(state.projects?.some(p=>p.e2e||p.images===false))for(const pr of state.prs||[])pr.statusCheckRollup=tagE2E(pr.statusCheckRollup,projectOf(pr));
  if(background&&['SELECT','TEXTAREA'].includes(document.activeElement?.tagName)&&app.contains(document.activeElement))deferred=true;
  else render();
  if(modal.open&&modalRender)refreshModal();
  celebrateNew();notifyReviewRequests();
  const p=ui.page==='workspace'&&project();
  if(p&&!closedLoaded(p)&&!closedTried.has(p.id)){closedTried.add(p.id);loadClosedWeeks();}
 }catch(e){console.error(e);if(!background)toast(`Warp Speed could not draw this page: ${e.message}`,'error');}
}
let deferred=false;
document.addEventListener('focusout',()=>setTimeout(()=>{if(deferred&&!['SELECT','TEXTAREA'].includes(document.activeElement?.tagName)){deferred=false;render();}},0));

/* ───────────────────────── Routing ───────────────────────── */

const PR_FILTERS=['open','you','stalled','waiting','closed'];
const PAGES=['projects','workspace','prs','activity','nudge','factory','improve','skills','guide','settings'];
const WORKSPACE_SCOPE_KEY='warpspeed-workspace-scope';
const allWorkspaceTab=tab=>tab==='triage'?'issues':['assigned','issues','prs','live','receipt'].includes(tab)?tab:'prs';
function readRoute({startup=false}={}){
 const q=new URLSearchParams(location.search),repo=q.get('project');
 const [name,branch]=String(repo||'').split('@');
 let scope=repo?name.toLowerCase().replaceAll('/','--')+(branch?`--${branch.toLowerCase().replace(/[^\w.-]+/g,'-')}`:''):'all';
 // A fresh home window remembers its Workspace scope. Explicit links and back/forward still own their scope.
 if(startup&&!location.search){try{scope=localStorage.getItem(WORKSPACE_SCOPE_KEY)||'all';}catch{}}
 if(scope!==ui.projectId)ui.closedWeeks=1;
 ui.projectId=scope;
 const page=q.get('page');
 ui.page=PAGES.includes(page)?page:repo?'workspace':'projects';
 ui.tab=['assigned','triage','issues','live','review','schedules','receipt','map','settings'].includes(q.get('tab'))?q.get('tab'):['launch','train'].includes(q.get('command'))?'issues':'prs';
 ui.receiptRange=receiptRangeOk(q.get('day'))?q.get('day'):'week';
 ui.skillDocId=q.get('doc')||'';
 ui.prFilter=PR_FILTERS.includes(q.get('filter'))?q.get('filter'):'open';
 const pr=Number(q.get('pr')),issue=Number(q.get('issue'));ui.focus=pr>0?{pr}:issue>0?{issue}:null;
}
// A pr or issue number in the URL opens that journey; a PR waits until the PR list has loaded.
function applyFocus(){
 const f=ui.focus,p=project();if(!f||!p||ui.page!=='workspace')return;
 if(f.issue){const id=`issue:https://github.com/${p.repo}/issues/${f.issue}`;if(ui.tab==='live')jl.livePr=id;else rj.sel[`issue-${p.id}`]=id;ui.focus=null;return;}
 const pr=state.prs?.find(x=>x.number===f.pr&&String(x.repo).toLowerCase()===String(p.repo).toLowerCase());if(pr){jl.livePr=pr.id;ui.focus=null;}
}
// The PR or issue whose journey is open, as the URL names it.
function focusParam(p){
 if(ui.focus)return ui.focus.pr?['pr',ui.focus.pr]:['issue',ui.focus.issue];
 const num=id=>String(id||'').startsWith('issue:')?['issue',id.split('/').pop()]:state.prs?.find(x=>x.id===id)?.number?['pr',state.prs.find(x=>x.id===id).number]:null;
 return ui.tab==='live'?num(jl.livePr):ui.tab==='issues'?num(rj.sel[`issue-${p.id}`]):null;
}
function writeRoute(replace=false){
 const url=new URL(location.href),named=url.searchParams.get('project');url.search='';
 if(ui.page!=='projects')url.searchParams.set('page',ui.page);
 const p=project(),repo=p?(p.branch?`${p.repo}@${p.branch}`:p.repo):ui.projectId!=='all'&&!state.projects.length?named:null;
 if(repo&&['workspace','prs','activity','nudge','factory','improve','skills','settings'].includes(ui.page))url.searchParams.set('project',repo);
 if(ui.page==='workspace'){
  if(loaded&&!p)ui.tab=allWorkspaceTab(ui.tab);
  try{localStorage.setItem(WORKSPACE_SCOPE_KEY,p?.id||'all');}catch{}
  if(ui.tab!=='prs')url.searchParams.set('tab',ui.tab);
 }
 if(ui.page==='workspace'&&ui.tab==='prs'&&ui.prFilter!=='open'&&PR_FILTERS.includes(ui.prFilter))url.searchParams.set('filter',ui.prFilter);
 const focus=p&&ui.page==='workspace'&&focusParam(p);if(focus)url.searchParams.set(...focus.map(String));
 if(ui.page==='workspace'&&ui.tab==='receipt'&&ui.receiptRange!=='week')url.searchParams.set('day',ui.receiptRange);
 if(ui.page==='skills'&&ui.skillDocId)url.searchParams.set('doc',ui.skillDocId);
 if(url.href!==location.href)history[replace?'replaceState':'pushState']({},'',url);
}
window.addEventListener('warpspeed-theme',()=>{window.warpspeedStyle?.paintMeta();render();});
// Once per device, a theme saved before Auto existed moves to Auto.
try{if(!localStorage.getItem('warpspeed-theme-auto')){localStorage.setItem('warpspeed-theme-auto','1');if(document.documentElement.dataset.themeMode!=='auto'){const root=document.documentElement;root.dataset.themeMode='auto';root.dataset.theme=window.warpspeedTheme?.byClock()||root.dataset.theme;localStorage.setItem('warpspeed-theme','auto');}}}catch{}
window.addEventListener('popstate',()=>{readRoute();if(modal.open)modal.close();render();if(ui.page==='skills')loadSkills();if(ui.page==='settings')loadConnections();});
function go(page,{replace=false}={}){
 ui.page=page;if(page!=='skills')ui.skillDocId='';
 if(modal.open)modal.close();
 writeRoute(replace);render();window.scrollTo({top:0});
 if(page==='skills')loadSkills();
 if(page==='settings')loadConnections();
}
function setProject(id){
 if(id===ui.projectId)return;
 ui.projectId=id;ui.selectedPRs=[];ui.prFilter='open';ui.closedWeeks=1;ui.historyError='';ui.prLimit=30;
 const p=project();if(p&&!p.observedAt&&p.provider==='github')syncProject(p,true);
}

/* ───────────────────────── Rendering ───────────────────────── */

// Background reads land in bursts (one per PR); they share one render on the next frame.
let renderFrame=0;
function renderSoon(){if(!renderFrame)renderFrame=requestAnimationFrame(()=>{renderFrame=0;render();});}
// A PR that is not open needs its per-PR reads only while it is the one on screen.
const readsFor=pr=>pr.state==='OPEN'||pr.id===jl.livePr;
// Agents come first: once half the REST hour is spent, the page shows what it has and stops refreshing on its own.
const pageReads=()=>{const b=state.rateLimit?.buckets?.find(x=>x.id==='core');return !b||b.remaining>=b.limit/2;};
/* A render rebuilds the page, so every pane scrolled away from its top is put back where it was. A pane is found again by
   its path of tag, first class and position, and data-scroll names what it shows: a pane showing something else starts at the top. */
const SCROLL_OWN='.agent-terminal,.pick-menu';
// Live logs read from their latest line: they open at the bottom and stay there unless the reader scrolled up.
const SCROLL_PIN='.agent-focus,.journey-logs,.issue-live-log';
const atBottom=e=>e.scrollHeight-e.scrollTop-e.clientHeight<24;
function scrollPath(el){
 const parts=[];
 for(let e=el;e&&e!==app;e=e.parentElement){if(e.id){parts.unshift('#'+e.id);break;}parts.unshift(`${e.tagName}.${String(e.className||'').trim().split(/\s+/)[0]}:${[...e.parentElement.children].indexOf(e)}:${e.dataset.scroll||''}`);}
 return parts.join('>');
}
function scrollFind(path){
 let at=app;
 for(const part of path.split('>')){
  if(part.startsWith('#')){at=document.getElementById(part.slice(1));if(!at)return null;continue;}
  const [tc,i,key]=part.split(':'),e=at.children[Number(i)];
  if(!e||`${e.tagName}.${String(e.className||'').trim().split(/\s+/)[0]}`!==tc||(e.dataset.scroll||'')!==key)return null;at=e;
 }
 return at===app?null:at;
}
const scrolledPanes=new Set();
let chromeMarkup=null;
app.addEventListener('scroll',event=>{
 const pane=event.target;
 if(pane instanceof Element&&!pane.matches(SCROLL_OWN)&&!pane.matches(SCROLL_PIN)){
  if(pane.scrollTop>0)scrolledPanes.add(pane);else scrolledPanes.delete(pane);
 }
},true);
function render(){withRenderReads(drawPage);}
function drawPage(){
 if(renderFrame){cancelAnimationFrame(renderFrame);renderFrame=0;}
 const scrolled=[...scrolledPanes].filter(e=>app.contains(e)&&e.scrollTop>0).map(e=>[scrollPath(e),e.scrollTop]);
 scrolledPanes.clear();
 const pinned=new Map([...app.querySelectorAll(SCROLL_PIN)].map(e=>[scrollPath(e),atBottom(e)?null:e.scrollTop]));
 applyFocus();
 const active=document.activeElement,focusId=app.contains(active)?active.id:'';
 let range=null;try{range=[active.selectionStart,active.selectionEnd];}catch{}
 const hadDock=!!app.querySelector('.action-dock'),hadPick=app.querySelector('.pick-menu'),pickScroll=hadPick?.scrollTop||0;
 const term=app.querySelector('.agent-terminal'),termRun=term?.dataset.run,termTop=term?.scrollTop,termPinned=!term||term.scrollHeight-term.scrollTop-term.clientHeight<24;
 const navOpen=app.querySelector('.bottom-nav')?.matches(':hover,:focus-within');
 const next=shell();
 if(!chromeMarkup){
  app.innerHTML=next.header+`<main class="page page-${ui.page}" id="main"></main>`+next.nav;
 }else{
  if(next.header!==chromeMarkup.header)app.firstElementChild.outerHTML=next.header;
  if(next.nav!==chromeMarkup.nav)app.lastElementChild.outerHTML=next.nav;
 }
 const main=document.getElementById('main'),pageClass=`page page-${ui.page}`;
 if(main.className!==pageClass)main.className=pageClass;
 if(next.workspace)drawWorkspace(main,next.workspace,chromeMarkup?.workspace);
 else main.innerHTML=next.content;
 const navChanged=next.nav!==chromeMarkup?.nav;
 chromeMarkup={header:next.header,nav:next.nav,workspace:next.workspace};
 for(const [path,top] of scrolled){const e=scrollFind(path);if(e){e.scrollTop=top;if(e.scrollTop>0)scrolledPanes.add(e);}}
 for(const e of app.querySelectorAll(SCROLL_PIN)){const top=pinned.get(scrollPath(e));e.scrollTop=top??e.scrollHeight;}
 // A rebuilt rail starts closed and would animate open again under the pointer; it stays open until the pointer leaves.
 if(navOpen&&navChanged){const n=app.querySelector('.bottom-nav');n?.classList.add('held');n?.addEventListener('mouseleave',()=>n.classList.remove('held'),{once:true});setTimeout(()=>{if(n&&!n.matches(':hover,:focus-within'))n.classList.remove('held');},600);}
 const termNow=app.querySelector('.agent-terminal');if(termNow)termNow.scrollTop=termNow.dataset.run===termRun&&!termPinned?termTop:termNow.scrollHeight;
 if(hadDock)for(const d of app.querySelectorAll('.action-dock'))d.classList.add('settled');
 const pickMenu=app.querySelector('.pick-menu');if(pickMenu&&hadPick){pickMenu.scrollTop=pickScroll;pickMenu.classList.add('settled');}
 receiptUI?.mounted();styleMenu.mounted();recordMenu.mounted();pageRecord?.refresh();
 if(focusId){const el=document.getElementById(focusId);if(el){el.focus({preventScroll:true});try{if(range?.[0]!=null)el.setSelectionRange(...range);}catch{}}}
 for(const all of [document.getElementById('select-all-prs'),document.getElementById('select-all-projects'),document.getElementById('select-all-bulk')])if(all)all.indeterminate=all.dataset.partial==='true';
 journeyMount();receiptMount();rjMount();codemapMount();factoryMount();placeRowMenus();
 if(state.setup?.needed&&!setupState.opened&&!modal.open)openSetup();
}
function isOpen(key,fallback=false){return detailsState.has(key)?detailsState.get(key):fallback;}
// A row menu floats above the table's scroll box, below its button or above it when the window has no room.
function placeRowMenus(){for(const m of document.querySelectorAll('details.row-menu[open]')){const pop=m.querySelector('.row-menu-pop'),b=m.querySelector('summary').getBoundingClientRect(),h=pop.offsetHeight;
 pop.style.left=`${Math.max(8,b.right-pop.offsetWidth)}px`;pop.style.top=`${b.bottom+6+h>innerHeight-8?b.top-6-h:b.bottom+6}px`;}}
addEventListener('scroll',placeRowMenus,true);addEventListener('resize',placeRowMenus);
document.addEventListener('toggle',e=>{const key=e.target.dataset?.key;if(key)detailsState.set(key,e.target.open);if(e.target.open&&e.target.matches?.('.row-menu')){for(const m of document.querySelectorAll('details.row-menu[open]'))if(m!==e.target)m.open=false;placeRowMenus();}if(e.target.open&&e.target.dataset?.fullRun)loadFullProgress(e.target.dataset.fullRun);},true);

const NAV=[['projects','grid','Projects'],['workspace','workspace','Workspace'],['prs','pr','Pull requests'],['activity','activity','Activity'],['nudge','shield','Shepherd'],['factory','gauge','Tokenomics'],['improve','sparkles','Self-improvement'],['settings','settings','Settings']];
function shell(){
 const runs=activeRuns(),run=runs[0],batch=activeBatch();
 const navItems=cls=>NAV.map(([id,ic,label])=>`<button class="${cls} ${ui.page===id?'active':''}" data-do="nav" data-page="${id}" ${ui.page===id?'aria-current="page"':''}>${icon(ic)}<span>${label}</span>${id==='activity'&&(run||batch)?'<i class="nav-live" aria-label="A run is active"></i>':''}</button>`).join('');
 const login=connections.github?.login;
 const banners=storageBanner()+quotaBanner()+agentFailureBanner(),page=pageBody();
 return {header:`<header class="topbar" data-topbar><div class="topbar-inner">
  <a class="brand" data-brand href="/" data-do="nav" data-page="projects" aria-label="Warp Speed home, Software Factory">${brandMarkup(Boolean(run||batch))}<span class="brand-text"><span class="brand-word" data-wordmark>${[...'Warp Speed'].map((c,i)=>`<b class="bl bl-${i}">${c===' '?'&nbsp;':c}${i===1?JACK_SVG:''}</b>`).join('')}</span><small class="brand-tag">Software Factory</small></span></a>
  <div class="top-actions">
   <button class="icon-button ${ui.page==='skills'?'active':''}" data-do="nav" data-page="skills" aria-label="Skills" title="Skills">${icon('book')}</button>
   <button class="icon-button ${ui.page==='guide'?'active':''}" data-do="nav" data-page="guide" aria-label="Guide" title="Guide">${icon('help')}</button>
   <button class="icon-button theme-toggle" data-theme-toggle data-do="theme" aria-label="Toggle light and dark theme" title="Toggle theme">${icon('sun','theme-sun')}${icon('moon','theme-moon')}</button>
   ${recordButton()}
   <button type="button" class="icon-button style-toggle" id="style-toggle" data-do="style" aria-haspopup="menu" aria-controls="style-menu" aria-expanded="${styleMenu.isOpen()}" aria-label="${toggleLabel(pageStyle())}" title="Page style">${icon('type')}</button>
   ${musicButton(music,{still:reducedMotion()})}
   <span class="avatar" role="img" aria-label="${login?`Signed in to GitHub as ${esc(login)}`:'Not signed in to GitHub'}" title="${login?`Signed in to GitHub as ${esc(login)}`:'Not signed in to GitHub'}">${userInitials()?esc(userInitials()):icon('user')}</span>
  </div></div>${SPIDERS}</header>`,
  content:typeof page==='string'?banners+page:'',
  workspace:typeof page==='string'?null:{...page,header:banners+page.header},
  nav:`<nav class="bottom-nav" data-nav aria-label="Main" style="--nav-n:${NAV.length}">${navItems('bottom-item')}</nav>`};
}
function storageBanner(){
 if(state.storageWarning)return `<div class="callout topaz" role="alert">${icon('alert')}<div><strong>Warp Speed cannot save yet</strong><p>${esc(state.storageWarning)}</p></div></div>`;
 if(!state.diskPressure?.blocked)return '';
 return `<div class="callout topaz" role="status">${icon('alert')}<div><strong>Work deferred for disk space</strong><p>${esc(state.diskPressure.message)}</p><button class="button small" data-do="nav" data-page="settings">Manage storage</button></div></div>`;
}
function quotaBanner(){
 const h=quotaProtection(state,selectedAgent());if(!h.active)return '';
 return `<div class="callout topaz" role="status">${icon('shield')}<div><strong>Quota protection: priority projects only</strong><p>${esc(h.reason)} Other projects have no new work or repairs until ${esc(new Date(h.until).toLocaleDateString())}.</p><button class="button small" data-do="nav" data-page="settings">Manage priorities</button></div></div>`;
}
function agentFailureBanner(){
 const h=agentHealth(state.runs,selectedAgent());
 if(!h)return '';
 return `<div class="callout topaz" role="alert">${icon('alert')}<div><strong>${esc(AGENT_NAMES[h.agent])} account needs attention</strong><p>${esc(h.message)}</p><button type="button" class="button small" data-do="nav" data-page="settings">Open Settings</button></div></div>`;
}
const SPIDER_SVG='<svg viewBox="0 0 24 22" aria-hidden="true" focusable="false"><g class="sp-legs"><path d="M9 9 4 5 1 7M9 11 3 10 0 13M9.5 13 4 15 2 19M10.5 14.5 7 18 6 22M15 9l5-4 3 2M15 11l6-1 3 3M14.5 13l5.5 2 2 4M13.5 14.5 17 18l1 4"/></g><ellipse class="sp-body" cx="12" cy="13" rx="4.2" ry="5"/><circle class="sp-body" cx="12" cy="7.2" r="2.8"/><circle class="sp-eye" cx="11" cy="7" r=".7"/><circle class="sp-eye" cx="13" cy="7" r=".7"/></svg>';
const SPIDERS=`<div class="hw-spiders" aria-hidden="true">${[[14,3,5,0],[47,30,20,2.6],[80,3,5,1.2]].map(([x,len,drop,d])=>`<i class="hw-spider" style="--x:${x}%;--len:${len}px;--drop:${drop}px;--d:-${d}s"><i class="hw-thread"></i>${SPIDER_SVG}</i>`).join('')}</div>`;
// The jump to hyperspace: star streaks fly out of a glowing centre, faster while agents run.
const WARP_STREAKS=Array.from({length:44},(_,i)=>{const r=n=>((Math.sin(i*12.9898+n*78.233)*43758.5453)%1+1)%1;
 return {a:(i*137.508+r(1)*24)%360,len:2.5+r(2)*7,w:.3+r(3)*.6,dur:.7+r(4)*1.1,seed:r(5),tone:i%3};});
let brandCache;
function brandMarkup(live){
 if(brandCache?.live!==live)brandCache={live,svg:brandMark(live)};
 return brandCache.svg;
}
function brandMark(live){const now=Date.now()/1000,pace=live?.5:1;
 const streaks=WARP_STREAKS.map(s=>{const d=s.dur*pace;return `<line class="warpspeed-streak t${s.tone}" x1="16" y1="16" x2="16" y2="-4" style="transform:rotate(${s.a.toFixed(1)}deg);--len:${s.len.toFixed(1)};--w:${s.w.toFixed(2)};--d:${d.toFixed(2)}s;--ph:-${((now+s.seed*d)%d).toFixed(2)}s"/>`;}).join('');
 return `<svg class="brand-mark warpspeed ${live?'is-live':''}" viewBox="0 0 32 32" aria-hidden="true"><defs><radialGradient id="warpspeed-void" cx="16" cy="16" r="15" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="var(--warpspeed-glow)"/><stop offset=".12" stop-color="var(--warpspeed-deep)" stop-opacity=".7"/><stop offset=".55" stop-color="var(--warpspeed-void)" stop-opacity=".95"/><stop offset="1" stop-color="var(--warpspeed-void)"/></radialGradient><clipPath id="warpspeed-clip"><circle cx="16" cy="16" r="15"/></clipPath></defs><circle cx="16" cy="16" r="15" fill="url(#warpspeed-void)"/><g clip-path="url(#warpspeed-clip)">${streaks}</g><circle class="warpspeed-core" cx="16" cy="16" r="1.6"/><circle class="warpspeed-rim" cx="16" cy="16" r="15"/></svg>`;}
function pageBody(){
 switch(ui.page){
  case 'workspace':return workspacePage();
  case 'prs':return prsPage();
  case 'activity':return activityPage();
  case 'nudge':return pageHeader('Shepherd','Shepherds every open PR until it lands.',projectSelect('nudge-project')+shepherdPause())+monitorWorkspace();
  case 'factory':return factoryPage();
  case 'improve':return improvePage();
  case 'skills':return skillsPage();
  case 'guide':return guidePage();
  case 'settings':return settingsPage();
  default:return projectsPage();
 }
}
function pageHeader(title,subtitle,actions=''){return `<header class="page-header"><div><h1>${esc(title)}</h1>${subtitle?`<p>${subtitle}</p>`:''}</div>${actions?`<div class="page-header-actions">${actions}</div>`:''}</header>`;}
function loadingBlock(text){return `<div class="loading-block" role="status"><span class="spinner" aria-hidden="true"></span><p>${esc(text)}</p></div>`;}
function emptyState(ic,title,text,action=''){return `<div class="empty-state">${icon(ic)}<h3>${esc(title)}</h3><p>${text}</p>${action}</div>`;}
function projectSelect(id,allLabel='All projects'){
 const options=[['all',allLabel],...[...state.projects].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>[p.id,p.name])];
 const current=options.find(([v])=>v===ui.projectId)||options[0],open=ui.projectMenu===id;
 const menu=open?`<div class="pick-menu" role="listbox" id="${id}-menu" aria-label="Project">${options.map(([v,name],i)=>`<button type="button" role="option" class="pick-option" id="${id}-opt-${i}" data-do="pickProject" data-value="${esc(v)}" aria-selected="${v===current[0]}">${icon('check','pick-check')}<span>${esc(name)}</span></button>`).join('')}</div>`:'';
 return `<div class="select-pill project-pick${open?' is-open':''}"><button type="button" class="pick-button" id="${id}" data-do="projectMenu" data-menu="${id}" aria-haspopup="listbox" aria-expanded="${open}" aria-controls="${id}-menu" aria-label="Project: ${esc(current[1])}">${icon('layers')}<span class="pick-label">${esc(current[1])}</span>${icon('down','select-caret')}</button>${menu}</div>`;
}
function closeProjectMenu(focus=false){
 const id=ui.projectMenu;if(!id)return false;
 ui.projectMenu=null;render();if(focus)document.getElementById(id)?.focus();return true;
}
/* Warp Speed's own dropdown in place of the browser's: a button showing the choice and a themed list. The value lives in a
   hidden input, so forms read it and data-change handlers run as they did for a select. It works the same inside dialogs,
   which are not re-rendered, and on pages, which are: the open menu is remembered by id across renders. */
let pickOpen=null;
function themedPick({id,name='',change='',label,value,options,small=false,wide=false}){
 const cur=options.find(o=>String(o.value)===String(value))||options[0],open=pickOpen===id;let group=null;
 const items=options.map(o=>{const head=o.group&&o.group!==group?`<div class="pick-group" role="presentation">${esc(o.group)}</div>`:'';group=o.group;
  return `${head}<button type="button" role="option" class="pick-option" data-pick-value="${esc(o.value)}" aria-selected="${o===cur}"${o.disabled?' disabled':''}>${icon('check','pick-check')}<span>${esc(o.label)}</span></button>`;}).join('');
 return `<div class="select-pill tpick${small?' small':''}${wide?' wide':''}${open?' is-open':''}" data-tpick="${esc(id)}"><input type="hidden" id="${esc(id)}"${name?` name="${esc(name)}"`:''}${change?` data-change="${esc(change)}"`:''} value="${esc(cur?.value??'')}"><button type="button" class="pick-button" id="${esc(id)}-button" data-tpick-toggle aria-haspopup="listbox" aria-expanded="${open}" aria-label="${esc(label)}: ${esc(cur?.label||'')}"><span class="pick-label">${esc(cur?.label||'')}</span>${icon('down','select-caret')}</button><div class="pick-menu" role="listbox" aria-label="${esc(label)}"${open?'':' hidden'}>${items}</div></div>`;
}
function tpickSet(box,open){
 const menu=box.querySelector('.pick-menu'),btn=box.querySelector('[data-tpick-toggle]');
 menu.hidden=!open;box.classList.toggle('is-open',open);btn.setAttribute('aria-expanded',String(open));pickOpen=open?box.dataset.tpick:null;
 if(open)(menu.querySelector('.pick-search input')||menu.querySelector('[aria-selected="true"]:not(:disabled)')||menu.querySelector('.pick-option:not(:disabled)'))?.focus();
}
// The map's legend colors light their files while pointed at or focused, without re-rendering the page.
for(const [on,off] of [['pointerover','pointerout'],['focusin','focusout']]){
 document.addEventListener(on,e=>{const b=e.target.closest?.('[data-map-focus]');if(b)focusCodeMap(b.dataset.mapFocus);});
 document.addEventListener(off,e=>{const b=e.target.closest?.('[data-map-focus]');if(b&&!b.contains(e.relatedTarget))focusCodeMap(null);});
}
document.addEventListener('click',e=>{
 const box=e.target.closest?.('[data-tpick]');
 for(const other of document.querySelectorAll('[data-tpick].is-open'))if(other!==box)tpickSet(other,false);
 if(!box)return;
 if(e.target.closest('[data-tpick-toggle]')){tpickSet(box,box.querySelector('.pick-menu').hidden);return;}
 const opt=e.target.closest('[data-pick-value]');if(!opt||opt.disabled)return;
 const input=box.querySelector('input[type="hidden"]');
 for(const o of box.querySelectorAll('[data-pick-value]'))o.setAttribute('aria-selected',String(o===opt));
 const name=opt.querySelector('.pick-name');if(name)box.querySelector('.pick-label').innerHTML=name.innerHTML;else box.querySelector('.pick-label').textContent=opt.textContent;
 tpickSet(box,false);box.querySelector('[data-tpick-toggle]').focus();
 if(input.value!==opt.dataset.pickValue){input.value=opt.dataset.pickValue;input.dispatchEvent(new Event('change',{bubbles:true}));}
},true);
document.addEventListener('keydown',e=>{
 const box=e.target.closest?.('[data-tpick]');if(!box)return;
 const menu=box.querySelector('.pick-menu'),opts=[...box.querySelectorAll('.pick-option:not(:disabled):not([hidden])')];
 if(e.key==='Enter'&&e.target.closest('.pick-search')){e.preventDefault();opts[0]?.click();return;}
 if(e.key==='Escape'&&!menu.hidden){e.preventDefault();e.stopPropagation();tpickSet(box,false);box.querySelector('[data-tpick-toggle]').focus();return;}
 if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();if(menu.hidden){tpickSet(box,true);return;}const k=opts.indexOf(document.activeElement);opts[(k+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length]?.focus();}
 if(e.key==='Tab'&&!menu.hidden)tpickSet(box,false);
},true);
/* A project's own settings: whether Warp Speed opens new PRs there and how many it keeps open, up to the most the
   project itself allows one author. They live in the shared project list, so every agent reads the same values. */
const projectMode=p=>p.contributionPaused?'paused':p.repairOnly?'repair':'contribute';
/* Reviewing other people's PRs is a maintainer's job, so the Review tab is on by default only where you review. A branch
   lane follows its project. */
const REVIEWS_DEFAULT=/^NVIDIA\/NemoClaw$/i;
function reviewsOn(p){
 const base=p?.branchOf?state.projects.find(x=>x.id===p.branchOf)||p:p;
 return !!base&&(base.reviewTab??REVIEWS_DEFAULT.test(base.repo||''));
}
function projectSettings(p){
 const mode=projectMode(p),max=p.upstreamCap||20,cap=Math.min(max,p.contributionLimit||5);
 const why={contribute:'Warp Speed repairs open PRs and opens new ones until the slots are full.',repair:'Warp Speed repairs open PRs and opens no new ones.',paused:'Warp Speed starts no new work here. Triage still reads issues.'}[mode];
 return `<section class="panel project-settings">
  <div class="ps-row"><div><strong>Mode</strong><small>${esc(why)}</small></div>${segmented('projectMode',[['contribute','Contribute'],['repair','Repair only'],['paused','Paused']],mode)}</div>
  <div class="ps-row"><div><strong>Reviews</strong><small>${reviewsOn(p)?'Shows the Review tab for PRs that ask you to review them.':'Hidden. You do not review other people\'s PRs here.'}</small></div>${segmented('projectReviews',[['on','On'],['off','Off']],reviewsOn(p)?'on':'off')}</div>
  <div class="ps-row${mode==='paused'?' is-off':''}"><div><strong>Open PR slots</strong><small>${p.upstreamCap?`Up to ${p.upstreamCap}, the most ${esc(p.name)} allows one author.`:`${esc(p.name)} sets no limit per author; up to 20.`}</small></div>${themedPick({id:'project-slots',change:'projectSlots',label:'Open PR slots',value:cap,options:Array.from({length:max},(_,i)=>({value:i+1,label:String(i+1)})),small:true})}</div>
 </section>`;
}
async function saveProjectReviews(p,on){
 try{await api(`/api/projects/${encodeURIComponent(p.id)}/reviews`,{on});await load();toast(on?'Review tab on.':'Review tab off.','success');}
 catch(e){toast(/^(Endpoint )?not found\.?$/i.test(e.message)?'The server has not loaded this yet. It restarts on its own once running agents finish; try again then.':e.message,'error');}
}
async function saveProjectSettings(p,change){
 try{await api(`/api/projects/${encodeURIComponent(p.id)}/settings`,{mode:projectMode(p),cap:Math.min(p.upstreamCap||20,p.contributionLimit||5),...change});await load();toast('Settings saved.','success');}
 catch(e){toast(/^(Endpoint )?not found\.?$/i.test(e.message)?'The server has not loaded this yet. It restarts on its own once running agents finish; try again then.':e.message,'error');}
}
function segmented(name,options,value){
 return `<div class="segmented" role="group">${options.map(([key,label,count])=>`<button type="button" data-do="${name}" data-value="${esc(key)}" aria-pressed="${String(key)===String(value)}">${label}${count!=null&&count!==''?`<span class="count">${count}</span>`:''}</button>`).join('')}</div>`;
}

/* ───────────────────────── Projects ───────────────────────── */

function userInitials(){
 const gh=connections.github||{};
 const words=String(gh.name||'').replace(/\([^)]*\)/g,' ').split(/\s+/).map(w=>w.replace(/[^\p{L}]/gu,'')).filter(Boolean);
 if(words.length)return (words[0][0]+(words.length>1?words[words.length-1][0]:'')).toUpperCase();
 return gh.login?gh.login.slice(0,2).toUpperCase():'';
}
function greeting(){const h=new Date().getHours();return h<5?'Burning the midnight oil':h<12?'Good morning':h<18?'Good afternoon':'Good evening';}
function projectsPage(){
 if(!loaded)return loadingBlock('Loading your projects…');
 const merged=state.projects.reduce((n,p)=>n+(p.mergedCount||0),0);
 const states=[...openPRStates().values()],stalled=states.filter(s=>s==='stalled').length,waiting=states.filter(s=>s==='maintainer').length;
 const initials=userInitials();
 const hidden=state.projects.filter(p=>ui.hiddenProjects.has(p.id)).length;
 const list=state.projects.filter(p=>ui.showHidden||!ui.hiddenProjects.has(p.id));
 const needsCount=p=>openPRs(p).filter(needsYou).length;
 list.sort(ui.projectSort==='name'?(a,b)=>a.name.localeCompare(b.name):ui.projectSort==='attention'?(a,b)=>needsCount(b)-needsCount(a)||(b.openCount||0)-(a.openCount||0)||a.name.localeCompare(b.name):(a,b)=>(b.mergedCount??-1)-(a.mergedCount??-1)||a.name.localeCompare(b.name));
 return `<section class="hero">
  <div class="hero-copy"><h1>${esc(greeting())}${initials?`, <span>${esc(initials)}</span>`:''}.</h1></div>
  <div class="hero-gems">
   ${heroGem('emerald','merge',merged,'merged','prs','merged','','overall')}
   ${heroGem('ruby','alert',stalled,'stalled','nudge','stalled','Open PRs Shepherd marked stalled: the same problem keeps coming back and nothing is moving them')}
   ${heroGem('topaz','clock',waiting,'waiting on maintainer','nudge','','Open PRs waiting on a maintainer: approving CI, a rerun or a required review')}
   ${heroGem('amethyst','sparkles',activeRuns().length,'agents running','activity','')}
   ${SHOW_AGI?(a=>heroGem('emerald','gauge',a.total?`${a.pct}%`:'–','AGI for PRs','activity','',a.total?`Of ${a.total} PRs opened since ${agiSince()}, ${a.auto} reached ready for review or landed with no person stepping in. You stepped in on ${a.helped}.`:`No PRs opened since ${agiSince()} yet.`,`RFR or landed, since ${agiSince()}`))(agiShare()):''}
  </div>
 </section>
 ${prFlow()}
 <div class="toolbar">
  ${segmented('projectSort',[['merged','Most merged'],['attention','Needs you'],['name','A–Z'],['lanes','Lanes']],ui.projectSort)}
  ${hidden?`<button class="button ghost small" data-do="toggleHidden" aria-pressed="${ui.showHidden}" title="${ui.showHidden?'Stop showing hidden projects':'Show hidden projects, to unhide them'}">${icon(ui.showHidden?'eye':'minus')}${hidden} hidden</button>`:''}
  <span class="toolbar-spacer"></span>
  <button class="button ghost" data-do="shareDashboard" data-shot-hide title="Download a picture of the whole dashboard">${icon('share')}Share</button>
  <button class="button ghost" data-do="discoverOpen" title="Find popular AI and AI agent projects on GitHub whose maintainers merge outside PRs">${icon('search')}Discover</button>
  <button class="button primary" data-do="onboardingOpen">${icon('plus')}Add project</button>
 </div>
 ${state.syncStatus?.kind==='rate-limit'?`<div class="callout topaz" role="status">${icon('clock')}<div><strong>GitHub sync paused</strong><p>${esc(state.syncStatus.message||'GitHub’s rate limit was reached. Saved counts are shown.')} Sync resumes after ${esc(exactTime(state.syncStatus.retryAt))}.</p></div></div>`:''}
 ${ui.projectSort==='lanes'?swimLanes():`<div class="project-grid${ui.batch.ids.size?' is-picking':''}">${list.map(projectCard).join('')||(state.projects.length?emptyState('search','No matching projects','Try another name, or add a new project.'):emptyState('layers','No projects yet','Pick some in setup, find active ones with Discover, or add any GitHub repository with Add project.'))}</div>`}
 ${(chosen=>batchDock(chosen,HOME_BATCH,'repair',`${chosen.some(p=>!ui.hiddenProjects.has(p.id))?`<button class="dock-action" data-do="hideProjects" title="Take the selected projects off the dashboard. Nothing about them changes.">${icon('minus')}<span>Hide</span></button>`:''}${chosen.some(p=>ui.hiddenProjects.has(p.id))?`<button class="dock-action" data-do="unhideProjects">${icon('eye')}<span>Unhide</span></button>`:''}`))(state.projects.filter(p=>p.queueTracked!==false&&ui.batch.ids.has(p.id)))}`;
}
const HOME_BATCH=['repair','learn','topup'];
/* Lanes: one swim lane per project, so it shows at a glance where the agents have room to open PRs, which lane is
   working, and which triaged and found no ready issue. */
const lanesCache={at:0,data:null,loading:false};
// What a lane is doing right now, from its own runs: triage first, then a launch, PR repairs, testing; idle otherwise.
// The fifth part is the Workspace tab that shows that work.
function laneState(l,p){
 const live=state.runs.filter(r=>r.status==='running'&&runInProject(r,p)),nums=rs=>[...new Set(rs.flatMap(r=>r.prIds?.length?r.prIds:[r.prId]).map(id=>state.prs.find(x=>x.id===id)?.number).filter(Boolean))].map(n=>`#${n}`).join(', ');
 const tri=live.find(r=>r.issueTask==='discover');
 if(tri){const own=tri.issueShortlist?.issues||[],short=own.filter(i=>['ready','needs-assessment'].includes(i.status)).length,checked=own.filter(i=>!i.skipped).length,of=tri.issuePool?.candidates;
  return ['run','Triaging','sapphire',[`${checked}${of?` of ${of}`:''} checked`,`${short} shortlisted`].join(' · '),'triage'];}
 const launch=live.find(r=>['implement','assess'].includes(r.issueTask)&&!r.prIds?.length);
 if(launch)return ['run',launch.issueTask==='assess'?'Researching':'Opening a PR','sapphire',runScopeName(launch),'issues'];
 const test=live.filter(r=>r.intent==='testing'),fix=live.filter(r=>r.intent!=='testing'&&(r.prId||r.prIds?.length));
 if(fix.length)return ['run',`Repairing ${plural(fix.length,'PR')}`,'sapphire',nums(fix),'prs'];
 if(test.length)return ['run',`Testing ${plural(test.length,'PR')}`,'sapphire',nums(test),'prs'];
 const w=String(l.next?.wait||'');
 if(!l.auto||/Auto launch is off|Contributions paused|Repair only|Excluded from automatic contributions|does not take AI-written/.test(w))return ['off',w.replace(/^This repository /,'')||'Off','muted','','prs'];
 if(/lane's cap|this line's share/.test(w))return ['full','Full, idle','topaz','','prs'];
 if(/day's target/.test(w))return ['done','Day\u2019s target met','emerald','','prs'];
 if(/found no/.test(w))return ['empty','No ready issues','ruby','','triage'];
 if(/triage failed/.test(w))return ['fail','Triage failed','ruby','','triage'];
 return ['wait','Idle','muted','','prs'];
}
function swimLanes(){
 if(!lanesCache.loading&&Date.now()-lanesCache.at>30000){lanesCache.loading=true;api('/api/lanes').then(d=>{Object.assign(lanesCache,{data:d.lanes,at:Date.now(),loading:false});render();},()=>{lanesCache.loading=false;lanesCache.at=Date.now();});}
 const all=lanesCache.data;if(!all)return `<div class="swim">${emptyState('layers','Reading the lanes','One moment.')}</div>`;
 const rows=all.map(l=>({l,p:state.projects.find(p=>p.id===l.id)})).filter(x=>x.p&&(ui.showHidden||!ui.hiddenProjects.has(x.p.id))).map(x=>({...x,st:laneState(x.l,x.p)}));
 const used=x=>Math.max(x.l.open,x.l.shares?.length?x.l.repoOpen:0);
 rows.sort((a,b)=>used(b)-used(a)||b.l.open-a.l.open||a.l.name.localeCompare(b.l.name));
 const pools=new Map(rows.filter(x=>x.st[0]!=='off').map(x=>[x.l.shares?.length?x.l.repo.toLowerCase():x.l.id,x])),inUse=[...pools.values()].reduce((n,x)=>n+used(x),0),cap=[...pools.values()].reduce((n,x)=>n+x.l.cap,0),empty=rows.filter(x=>x.st[0]==='empty').length;
 const ago=t=>t?relative(t):'never';
 const live=new Set(state.runs.filter(r=>r.status==='running').flatMap(r=>r.prIds?.length?r.prIds:[r.prId]));
 /* A slot is coloured by its PR as Shepherd last judged it: green ready for review, blue being repaired, red stalled with
    nothing working on it, amber blocked on someone else (workflow approval, /ok-to-test, a review), grey waiting. */
 const slotOf=(pr,sib)=>{const e=state.monitor?.prs?.[pr.id],rd=pr.readiness?.head===pr.headRefOid?pr.readiness:null;
  const k=isReadyNow(pr)?'rfr':live.has(pr.id)||e?.state==='working'?'fix':e?.state==='stalled'?'bad':rd?.state==='blocked'?(e?.state==='waiting'?'held':'bad'):'wait';
  const why={rfr:'ready for review',fix:'being repaired',bad:`failed${rd?.detail?`: ${rd.detail}`:''}`,held:`waits: ${e?.reason||rd?.detail||''}`,wait:'waiting'}[k];
  return `<i class="on is-${k}${sib?' sib':''}" title="${esc(`#${pr.number} ${why}`.slice(0,300))}"></i>`;};
 const lane=x=>{const {l,st,p}=x,all=used(x),sibs=l.shares?.length?state.projects.filter(q=>q.id!==p.id&&q.queueTracked!==false&&q.repo.toLowerCase()===p.repo.toLowerCase()):[];
  const mineOpen=openPRs(p),theirs=sibs.flatMap(openPRs).filter(pr=>!mineOpen.includes(pr)),shown=[...mineOpen.map(pr=>slotOf(pr,false)),...theirs.map(pr=>slotOf(pr,true))];
  const slots=[...shown,...Array.from({length:Math.max(0,all-shown.length)},()=>'<i class="on is-wait"></i>'),...Array.from({length:Math.max(0,l.cap-Math.max(all,shown.length))},()=>'<i></i>')].join('');
  const t=l.triage,tri=t?`Last triage ${ago(t.at)}${t.status==='running'?' (running)':`: ${plural(t.screened,'issue')} screened, ${t.ready} ready${t.quick?`, ${t.quick} quick`:''}${t.rescreen?' · full re-screen':''}`}`:'Never triaged';
  return `<div class="swim-row is-${st[0]}" role="button" tabindex="0" data-do="openProject" data-id="${esc(l.id)}" data-tab="${st[4]}">
   <div class="swim-name">${projectLogo(p,'sm')}<span><strong>${esc(l.name)}</strong><small>${esc(l.lane==='own'?'Own lane':'Upstream lane')}</small></span></div>
   <div class="swim-slots" title="${l.shares?.length?`${l.open} from this line, ${all-l.open} from ${l.shares.join(', ')}; one cap of ${l.cap}`:`${l.open} open of ${l.cap}`}">${slots}<b>${all} of ${l.cap} used</b>${l.shares?.length?`<small>shared with ${esc(l.shares.join(', '))}</small>`:''}</div>
   <div class="swim-state"><span class="swim-chip tone-${st[2]}">${st[0]==='run'?'<span class="live-dot"></span>':''}${esc(st[1])}</span><small>${esc(st[3]||tri)}</small></div>
   <div class="swim-why">${esc(l.next?.wait||(st[0]==='run'?'Working now.':''))}</div>
  </div>`;};
 return `<section class="swim" aria-label="Lanes">
  <header class="swim-head"><span><strong>${inUse}</strong> of ${cap} PR slots used</span><span class="swim-key"><i class="is-rfr"></i>Ready for review<i class="is-fix"></i>Repairing<i class="is-bad"></i>Failed<i class="is-held"></i>Blocked on others<i class="is-wait"></i>Waiting</span><span><strong>${rows.filter(x=>x.st[0]==='run').length}</strong> working</span><span class="${empty?'is-empty':''}"><strong>${empty}</strong> found no ready issue</span><small>Read ${ago(new Date(lanesCache.at).toISOString())}</small></header>
  ${rows.map(lane).join('')}
 </section>`;
}
/* The range on the home page (since the last 6 PM at least eight hours back, a week or a month): the PRs opened in it,
   then every PR opened, worked on, readied or merged in it, each in exactly one state: landed in the range, under repair
   now, ready for review now (repaired), or stalled short of it. Each tile notes the total now and shows its PRs. */
const OVERNIGHT_RANGES=[['night','Overnight'],['week','1 week'],['month','1 month']];
// Ready for review counts what is ready now: a PR that merged is Landed, and one closed, back in draft or stalled is not ready.
const stillReady=p=>p.state==='OPEN'&&!p.isDraft&&!['stalled','held','needs-you'].includes(state.monitor?.prs?.[p.id]?.state);
const READY_LABELS=new Set(['Await required review','Await a reviewer']);
const flowChip=(p,w)=>{const q=projectOf(p);return `<button type="button" class="on-chip" data-do="workOnPR" data-id="${esc(p.id)}" title="${esc(`${q?.name||p.repo} #${p.number}: ${p.title||''}${w?`\n${w(p)}`:''}`)}">${q?projectLogo(q,'sm'):''}<span>#${p.number}</span></button>`;};
// A row of tiles: [key, tone, icon, label, PRs, note, why a PR is there, extra], each showing its count and its PRs.
const flowRow=(tiles,cols=tiles.length)=>`<div class="flow-row" style="--flow-cols:${cols}">${tiles.map(([key,tone,ic,label,prs,sub,w,extra,value])=>value!=null?`<div class="flow-tile tone-${tone}" data-flow="${key}"><span class="flow-head"><span class="on-icon">${icon(ic)}</span><strong>${esc(value)}</strong><small>${esc(label)}</small></span>${sub?`<em>${esc(sub)}</em>`:''}${extra||''}</div>`:`<div class="flow-tile tone-${tone}${ui.flowFocus?.key===key&&Date.now()<ui.flowFocus.until?' is-focus':''}" data-flow="${key}"><span class="flow-head"><span class="on-icon">${icon(ic)}</span><strong>${prs.length}</strong><small>${esc(label)}</small></span>${extra||''}${sub?`<em>${esc(sub)}</em>`:''}<div class="on-chips">${prs.slice(0,12).map(p=>flowChip(p,w)).join('')||'<span class="muted">None</span>'}${prs.length>12?`<span class="muted">+${prs.length-12}</span>`:''}</div></div>`).join('')}</div>`;
const stalledWhy=p=>p.isDraft?'Still a draft':`${nextAction(p).owner}: ${nextAction(p).label}`;
// Who holds a stalled PR's next step: you, a project maintainer (approving CI, /ok-to-test), or CI and upstream.
// Who Shepherd waits on; a wait it recorded without one falls back to the last Goal's hand-back on the same head.
const goalOwner=p=>{const r=state.runs.filter(r=>r.goal?.end&&(r.prIds||[]).includes(p.id)).sort((a,b)=>String(b.finishedAt||'').localeCompare(String(a.finishedAt||'')))[0];
 const end=r?.goal?.end,read=state.monitor?.prs?.[p.id]?.diagnosis?.at,who=end?.head===p.headRefOid&&end.kind==='blocked'?({reviewer:'reviewers'}[end.owner]||end.owner||''):'';
 // Shepherd reading it later and waiting rather than handing it to you means the step is not yours.
 return who==='you'&&read&&String(r?.finishedAt||'')<read?'':who;};
const shepherdOwner=p=>{const e=state.monitor?.prs?.[p.id];return e?.state==='waiting'?e.owner||goalOwner(p):'';};
function stalledBar(stalled){
 const holder=p=>{const s=shepherdOwner(p);if(s)return s==='you'?'you':['maintainer','reviewers'].includes(s)?'maintainer':'other';const o=nextAction(p).owner||'';return o==='You'?'you':/maintainer/i.test(o)?'maintainer':'other';};
 const split=[['you','You','ruby'],['maintainer','Maintainers','topaz'],['other','CI or upstream','muted']].map(([k,label,tone])=>[label,tone,stalled.filter(p=>holder(p)===k).length]).filter(x=>x[2]);
 return stalled.length?`<div class="on-bar">${split.map(([label,tone,n])=>`<span class="tone-${tone}" style="flex:${n}" title="${esc(`${label}: ${n}`)}"></span>`).join('')}</div><div class="on-legend">${split.map(([label,tone,n])=>`<span class="tone-${tone}"><i></i>${esc(label)} ${n}</span>`).join('')}</div>`:'';
}
// A launch that opened the PR is still its run; other issue tasks cover only the PRs they name.
const isRunningPR=p=>activeRuns().some(r=>(r.issueTask&&r.issueTask!=='implement'?r.prId===p.id||(r.prIds||[]).includes(p.id):runCoversPR(r,p)));
const isReadyNow=p=>!p.isDraft&&!needsYou(p)&&READY_LABELS.has(nextAction(p).label)&&stillReady(p);
/* Shepherd at a glance: every open PR it watches, the PRs a Shepherd-started agent took to ready for review, those of
   them that landed, and the watched PRs Shepherd marked stalled. */
// A PR that is not ready and whose next step is a maintainer's or reviewer's (approving CI, a rerun, a required approval).
const onMaintainer=pr=>approvalHeld(pr)||['maintainer','reviewers'].includes(shepherdOwner(pr))||/maintainer/i.test(nextAction(pr).owner||'');
function shepherdTiles(p){
 const inScope=pr=>!pr.watch&&projectOf(pr)&&(!p||projectOf(pr).id===p.id||pr.repo===p.repo);
 const mine=state.prs.filter(inScope),watched=mine.filter(pr=>pr.state==='OPEN');
 const by=state.runs.filter(r=>r.monitorNudge),covers=(rs,pr)=>rs.some(r=>runCoversPR(r,pr));
 const toReady=mine.filter(pr=>covers(by.filter(r=>r.goal?.end?.kind==='rfr'),pr)),landed=mine.filter(pr=>pr.state==='MERGED'&&covers(by,pr));
 const held=watched.filter(pr=>!isRunningPR(pr)&&!isReadyNow(pr)).sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
 const states=openPRStates(),approval=held.filter(onMaintainer),stalled=watched.filter(pr=>states.get(pr.id)==='stalled');
 const asks=Object.values(state.monitor?.asks||{}).filter(a=>a.state==='waiting'&&(!p||a.repo?.toLowerCase()===p.repo?.toLowerCase()));
 return `<div class="pr-flow shepherd-flow">${flowRow([['watched','sapphire','shield','Under monitoring',watched,'',null],['ready','violet','check','Shepherded to ready for review',toReady,`${toReady.filter(pr=>pr.state==='OPEN').length} still open`,null],
  ['landed','emerald','merge','Landed',landed,'',null],['approval','topaz','clock','Waiting on maintainer approval',approval,approval.filter(approvalHeld).length?`${approval.filter(approvalHeld).length} with CI held for approval`:'',stalledWhy],
  ['stalled','ruby','alert','Stalled now',stalled,'',stalledWhy,stalledBar(stalled)],
  ['asks','topaz','clock','Waiting on issue assignment',null,'',null,`<div class="on-chips">${asks.map(a=>`<a class="on-chip" href="${esc(a.url)}" target="_blank" rel="noreferrer" title="${esc(`${a.repo} #${a.number}: ${a.title||''}\n${a.reason||''}`)}">${projectByRepo(a.repo)?projectLogo(projectByRepo(a.repo),'sm'):''}<span>#${a.number}</span></a>`).join('')||'<span class="muted">None</span>'}</div>`,asks.length]].filter(tile=>(tile[8]??tile[4]?.length??0)>0))}</div>`;
}
// Each open PR in exactly one state, the same on the dashboard and in Tokenomics' lanes.
// Stalled is Shepherd's own state: the same problem keeps coming back and nothing is moving the PR.
const OPEN_STATES_SHOWN=[['repair','Repairing','var(--amethyst)'],['ready','Ready for review','var(--emerald)'],['maintainer','Waiting on maintainer','var(--topaz)'],['you','Needs you','var(--sapphire)'],['held','On hold','var(--ink-2)'],['waiting','Waiting on CI or others','var(--line)'],['stalled','Stalled','var(--ruby)']];
function openPRStates(prs=state.prs){
 const all=prs===state.prs;
 if(all&&renderReads?.openStates)return renderReads.openStates;
 const open=prs.filter(p=>p.state==='OPEN'&&!p.watch&&projectOf(p)),shepherd=p=>state.monitor?.prs?.[p.id]?.state;
 const statuses=new Map(open.map(p=>[p.id,isRunningPR(p)||shepherd(p)==='working'?'repair':isReadyNow(p)?'ready':onMaintainer(p)?'maintainer':shepherd(p)==='stalled'?'stalled':needsYou(p)?'you':shepherd(p)==='held'?'held':'waiting']));
 if(all&&renderReads)renderReads.openStates=statuses;
 return statuses;
}
function prFlow(){
 const range=OVERNIGHT_RANGES.some(([v])=>v===ui.overnightRange)?ui.overnightRange:'night';
 const d=new Date(Date.now()-8*36e5);if(d.getHours()<18)d.setDate(d.getDate()-1);d.setHours(18,0,0,0);
 const from=range==='week'?Date.now()-7*864e5:range==='month'?Date.now()-30*864e5:d.getTime();
 const since=range==='night'?`since ${dayLabel(from).replace(/^Yesterday$/,'yesterday')} 6 PM`:`since ${new Date(from).toLocaleDateString(undefined,{month:'short',day:'numeric'})}`;
 const mine=state.prs.filter(p=>!p.watch&&projectOf(p)),after=v=>(Date.parse(v||0)||0)>=from,open=mine.filter(p=>p.state==='OPEN');
 const rfrIds=new Set(state.runs.filter(r=>r.goal?.end?.kind==='rfr'&&after(r.finishedAt)).flatMap(r=>r.prIds||[]));
 const now=openPRStates(),busy=new Set(open.filter(p=>now.get(p.id)==='repair').map(p=>p.id));
 const ready=open.filter(p=>now.get(p.id)==='ready');
 const landed=mine.filter(p=>p.state==='MERGED'&&after(p.mergedAt)),opened=mine.filter(p=>after(p.createdAt)&&(p.state!=='CLOSED'||p.acceptance));
 const worked=p=>runsForPR(p).some(r=>r.kind==='command'&&prWork(r)&&!r.issueTask&&(r.status==='running'||after(r.startedAt)||after(r.finishedAt)));
 const touched=open.filter(p=>after(p.createdAt)||rfrIds.has(p.id)||worked(p));
 const underRepair=touched.filter(p=>busy.has(p.id)),repaired=touched.filter(p=>ready.includes(p));
 const repairHolds=open.filter(p=>!shepherdPaused(projectOf(p))).map(p=>state.monitor?.prs?.[p.id]).filter(e=>e?.state==='held');
 const retryHolds=repairHolds.filter(e=>Date.parse(e.retryAt)>Date.now()).sort((a,b)=>a.retryAt.localeCompare(b.retryAt)),diskHolds=repairHolds.filter(e=>e.diskHold);
 const repairNote=diskHolds.length?`${plural(diskHolds.length,'repair')} deferred for disk space`:state.diskPressure?.blocked?'Some work is waiting for disk space':retryHolds.length?`${plural(retryHolds.length,'retry')} held · eligible ${dayLabel(retryHolds[0].retryAt)} ${clock(retryHolds[0].retryAt)}`:'';
 const allLanded=state.projects.reduce((n,p)=>n+(p.mergedCount||0),0),when=range==='night'?'overnight':range==='week'?'this week':'this month';
 // What the range cost, priced on the server: one row per model with its share of the spend.
 const spent=factoryData(`/api/usage?from=${Math.floor(from/6e5)*6e5}`)?.data,COST_COLORS=['var(--amethyst)','var(--sapphire)','var(--emerald)','var(--topaz)'];
 const costModels=(spent?.models||[]).filter(x=>x.usd>0).sort((a,b)=>b.usd-a.usd).slice(0,4),costTop=costModels[0]?.usd||1;
 // Spend stays hidden until the eye beside it shows it, so the dashboard can be shared or screenshotted as is.
 const shown=ui.showCost,hide=v=>shown?v:'•••';
 const costBar=`<button type="button" class="cost-eye" data-do="toggleCost" aria-pressed="${shown}" title="${shown?'Hide':'Show'} the spend">${icon(shown?'eye':'eye-off')}</button>${costModels.length?`<ul class="cost-models">${costModels.map((x,i)=>`<li style="--c:${COST_COLORS[i]}"${shown?` title="${esc(`${x.model}: ${usd(x.usd)} over ${plural(x.runs,'agent run')}`)}"`:''}><span class="cost-name"><i></i>${esc(x.model)}</span><b>${esc(hide(usd(x.usd)))}</b><span class="cost-track"><span style="width:${(100*x.usd/costTop).toFixed(1)}%"></span></span></li>`).join('')}</ul>`:''}`;
 const tiles=[['open','sapphire','pr','Opened',opened,`${open.length} open overall`,null],['repair','amethyst','wrench','Under repair',underRepair,repairNote,null],
  ['ready','violet','check','Ready for review',repaired,`${ready.length} ready overall`,null],['landed','emerald','merge','Landed',landed,`${allLanded} all time`,null],
  ['cost','topaz','gauge','Cost',null,spent&&shown?`${plural(spent.runs,'agent run')} · ${fxTok(spent.tokens)} tokens`:'',null,costBar,spent?hide(usd(spent.usd??0)):'…']];
 return `<section class="pr-flow" aria-label="PR flow">
  <header>${themedPick({id:'overnight-range',change:'overnightRange',label:'Show',value:range,options:OVERNIGHT_RANGES.map(([value,label])=>({value,label})),small:true})}<small>${esc(since)}</small></header>
  ${flowRow(tiles,5)}
 </section>`;
}
function heroGem(tone,ic,value,label,page,filter,title='',span=''){
 return `<button class="hero-gem tone-${tone}" data-do="heroGem" data-page="${page}" data-filter="${filter}"${title?` title="${esc(title)}"`:''}><span class="hero-gem-icon">${icon(ic)}</span><strong>${value}</strong><small>${esc(label)}</small>${span?`<em class="hero-gem-span">${esc(span)}</em>`:''}</button>`;
}
/* AGI for PRs: of the PRs opened since counting began, the share that reached ready for review or landed with no
   person stepping in. A PR you had to nudge or look after counts against it: a run, batch or note of yours from this page,
   Check now, ready, review requests, comments or testing from the page, or asking an agent about it in chat. */
const AGI_SINCE=new Date(2026,10,17).getTime(),agiSince=()=>new Date(AGI_SINCE).toLocaleDateString(undefined,{month:'short',day:'numeric'});
// Hidden on the dashboard for now; the touches it counts are still recorded, and warpspeedAgi() reads it in the console.
const SHOW_AGI=false;
globalThis.warpspeedAgi=()=>agiShare();
function agiShare(){
 const me=String(connections.github?.login||'').toLowerCase();
 const recent=t=>(Date.parse(t)||0)>=AGI_SINCE,rfr=new Set(state.runs.filter(r=>r.goal?.end?.kind==='rfr'&&recent(r.finishedAt)).flatMap(r=>r.prIds||[]));
 const prs=state.prs.filter(p=>!p.watch&&(!me||String(p.author?.login||'').toLowerCase()===me)&&recent(p.createdAt));
 const reached=p=>p.mergedAt&&recent(p.mergedAt)||rfr.has(p.id)||prReady(p);
 const yours=r=>r.origin==='page'||(r.notes||[]).some(n=>n.by==='page');
 const on=pr=>state.runs.filter(r=>(r.prIds||[]).includes(pr.id)||r.prId===pr.id||r.scope?.[0]===pr.repo&&(r.openedPRs||[]).includes(pr.number));
 const touched=pr=>pr.humanTouches?.length||pr.chatTouches?.length||on(pr).some(yours);
 const auto=prs.filter(pr=>reached(pr)&&!touched(pr)).length,helped=prs.filter(touched).length;
 return {auto,helped,total:prs.length,pct:prs.length?Math.round(auto/prs.length*100):0};
}
function saveHidden(){try{localStorage.setItem('warpspeed-hidden-projects',JSON.stringify([...ui.hiddenProjects]));}catch{}}
const pickable=p=>p.queueTracked!==false&&(ui.showHidden||!ui.hiddenProjects.has(p.id));
function projectCard(p){
 const open=openPRs(p),needs=open.filter(needsYou).length,limit=p.contributionLimit;
 const count=p.observedAt?(p.openCount??open.length):null;
 const running=state.runs.some(r=>r.status==='running'&&runInProject(r,p));
 const health=projectHealth(p,state.prs);
 const tags=[quotaBlock(state,[p],selectedAgent())&&['Budget paused','topaz','No new work or repairs until the monthly reset.','pause'],p.maintainer&&['Maintainer','amethyst',`You have ${p.maintainer} access on GitHub as ${connections.github?.login||'you'}.`,'shield'],health&&[health.label,health.kind==='fire'?'topaz':'muted',health.detail,health.kind==='fire'&&'flame'],p.repairOnly&&['Repair only','sapphire'],p.contributionPaused&&['Paused','muted'],p.queueTracked===false&&['Outside queue','muted'],p.provider==='gitlab'&&['GitLab · not tracked','muted'],p.error&&[state.syncStatus?.kind==='rate-limit'?'Saved data':'Sync failed','ruby'],p.syncing&&['Refreshing…','amethyst']].filter(Boolean);
 const used=slotPeers(p).length?slotsUsed(p):count,pct=limit&&used!=null?Math.min(100,Math.round(used/limit*100)):0;
 const picked=ui.batch.ids.has(p.id),pick=p.queueTracked!==false?`<label class="card-check" title="Select ${esc(p.name)} for an action"><input type="checkbox" data-change="batchProject" value="${esc(p.id)}" ${picked?'checked':''} aria-label="Select ${esc(p.name)}"></label>`:'';
 if(ui.hiddenProjects.has(p.id))tags.unshift(['Hidden','muted','Hidden from the dashboard. Select it and choose Unhide to bring it back.']);
 return `<div data-card class="project-card-wrap${picked?' selected':''}${ui.hiddenProjects.has(p.id)?' is-hidden':''}">${pick}<button class="project-card ${running?'is-running':''}" data-do="openProject" data-id="${esc(p.id)}" aria-label="Open ${esc(p.name)}" title="${esc(p.repo)} · ${p.observedAt?'Checked '+relative(p.observedAt):'Not synced yet'}">
  <span class="project-card-head">${projectLogo(p,'lg')}<span class="project-card-name"><strong>${esc(p.name)}</strong><small>${esc(p.repo)}</small></span>${running?`<span class="running-chip">${gemDot('amethyst','pulse')}Running</span>`:''}</span>
  <span class="project-card-stats">
   <span><b>${count??'-'}</b><small>open${limit?slotPeers(p).length?` · ${used} of ${limit} slots`:` of ${limit}`:''}</small></span>
   <span><b class="merged">${p.mergedCount??'-'}</b><small>merged</small></span>
   <span><b class="${needs?'needs':''}">${p.observedAt?needs:'-'}</b><small>need you</small></span>
  </span>
  ${limit&&used!=null?`<span class="capacity ${used>=limit?'full':''}" title="${p.observedAt?esc(slotText(p)):''}"><i style="width:${pct}%"></i></span>`:'<span class="capacity empty"></span>'}
  ${tags.length?`<span class="tags">${tags.map(([t,tone,tip,ic])=>`<span class="tag tone-${tone}"${tip?` title="${esc(tip)}"`:''}>${ic?icon(ic):''}${esc(t)}</span>`).join('')}</span>`:''}
 </button></div>`;
}
const compact=n=>n>=1e3?`${(n/1e3).toFixed(n>=1e5?0:1).replace(/\.0$/,'')}k`:String(n);
let discoverState={loading:false,error:'',data:null};
function discoverDialog(){
 const {loading,error,data}=discoverState,list=data?.projects||[],days=data?.windowDays||30;
 const body=loading?`<p class="hint">${icon('clock')}Searching GitHub. This takes about 20 seconds.</p>`:error?`<p class="error-text" role="alert">${esc(error)}</p>`:!list.length?'<p class="hint">No new projects matched. Try Refresh later.</p>':
  `<ul class="bulk-list discover-list">${list.map(p=>`<li><span><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.repo)}</a> <small class="discover-meta">${icon('star')}${compact(p.stars)}${p.language?` · ${esc(p.language)}`:''}</small></span><button class="button ghost small" data-do="discoverAdd" data-url="${esc(p.url)}">${icon('plus')}Add</button>
   ${p.description?`<small>${esc(p.description)}</small>`:''}
   <small class="effort-line">${p.outsideMerged}${p.capped?'+':''} outside PRs merged in ${days} days${p.medianDays!=null?`, usually within ${p.medianDays<1?'a day':plural(Math.round(p.medianDays),'day')}`:''} · ${compact(p.openPRs)} open PRs</small></li>`).join('')}</ul>`;
 return `<div class="dialog-form"><header class="dialog-head"><span class="dialog-icon">${icon('search')}</span><div><h2 id="dialog-title">Discover projects</h2><p>Popular AI and AI agent repositories on GitHub with recent activity, ranked by how many outside contributors' PRs maintainers merged in the last ${days} days and how fast. Projects you already track are hidden.</p></div></header>
  ${body}
  <footer class="dialog-actions">${data?`<span class="hint">Checked ${esc(relative(data.at))}</span>`:''}<button type="button" class="button ghost" data-do="discoverRefresh" ${loading?'disabled':''}>${icon('refresh')}Refresh</button><button type="button" class="button ghost" data-do="closeModal">Close</button></footer></div>`;
}
async function loadDiscover(refresh){
 discoverState={...discoverState,loading:true,error:''};refreshModal();
 try{discoverState={loading:false,error:'',data:await api('/api/discover'+(refresh?'?refresh=1':''))};}
 catch(e){discoverState={...discoverState,loading:false,error:/not found/i.test(e.message)?'Restart Warp Speed to turn on Discover.':e.message};}
 refreshModal();
}
const SETUP_STEPS=['Tools','Agent','Git identity','Checkouts','Projects'];
let setupState={opened:false,step:0,data:null,conn:null,error:'',saving:false,answers:{}};
async function openSetup(){
 setupState={...setupState,opened:true,step:0,error:'',saving:false};
 openModal(setupDialog(),{label:'dialog-title',render:setupDialog});
 await loadSetup();
}
async function loadSetup(){
 try{const [data,conn]=await Promise.all([api('/api/setup'),api('/api/connections')]);
  const a=setupState.answers;
  setupState.data=data;setupState.conn=conn;
  setupState.answers={agent:a.agent??data.agent,model:a.model??data.model,name:a.name??data.profile.name,email:a.email??data.profile.email,checkouts:a.checkouts??data.profile.checkouts,searchRoots:a.searchRoots??(data.profile.searchRoots||[]).join('\n'),projects:a.projects??data.projects.filter(p=>p.picked).map(p=>p.id)};
  setupState.error='';
 }catch(e){setupState.error=/not found/i.test(e.message)?'Restart Warp Speed to turn on setup.':e.message;}
 refreshModal();
}
function setupCapture(){
 const form=modal.querySelector('#setup-form');if(!form)return;
 const f=new FormData(form),a=setupState.answers;
 for(const k of ['name','email','checkouts','searchRoots','model'])if(f.has(k))a[k]=String(f.get(k)).trim();
 if(f.has('agent'))a.agent=f.get('agent');
 if(form.querySelector('[name="project"]'))a.projects=f.getAll('project');
}
function setupRow(ok,title,detail,fix=''){
 return `<li class="setup-check ${ok?'ok':'todo'}">${icon(ok?'check':'alert')}<span><strong>${esc(title)}</strong><small>${esc(detail)}</small>${!ok&&fix?`<code>${esc(fix)}</code>`:''}</span></li>`;
}
function setupDialog(){
 const {step,data,conn,error,saving,answers:a}=setupState;
 const stepper=`<ol class="setup-steps">${SETUP_STEPS.map((s,i)=>`<li class="${i===step?'on':i<step?'done':''}">${i<step?icon('check'):i+1}<span>${esc(s)}</span></li>`).join('')}</ol>`;
 let body='';
 if(!data)body=error?`<p class="error-text" role="alert">${esc(error)}</p>`:loadingBlock('Checking your tools…');
 else if(step===0){
  const cx=conn?.codex,cu=conn?.cursor,anyAgent=cx?.connected||cu?.connected;
  body=`<p class="hint">Warp Speed runs on your machine with your own sign-ins. Nothing here is sent anywhere.</p><ul class="setup-list">
   ${setupRow(data.node.ok,`Node.js ${data.node.version}`,data.node.ok?'Version 22 or later.':'Warp Speed needs Node.js 22 or later.','brew install node')}
   ${setupRow(data.git.installed,'Git',data.git.installed?data.git.version:'Not found.','xcode-select --install')}
   ${setupRow(data.gh.installed&&!!data.gh.login,'GitHub CLI',!data.gh.installed?'Not found.':data.gh.login?`Signed in as ${data.gh.login}.`:'Not signed in.',!data.gh.installed?'brew install gh && gh auth login':'gh auth login')}
   ${setupRow(anyAgent,'Coding agent',[cx?.connected&&'Codex is ready',cu?.connected&&'Cursor is ready'].filter(Boolean).join(' · ')||'Neither Codex nor Cursor is signed in.','npm install -g @openai/codex && codex login')}
  </ul><p class="hint">Fix anything marked, then press Check again. You can continue and fix it later.</p>`;
 }else if(step===1){
  const card=(id,label,c)=>`<label class="setup-choice"><input type="radio" name="agent" value="${id}" ${a.agent===id?'checked':''}><span><strong>${label}</strong><small>${c?.connected?'Connected':esc(c?.message||'Not set up')}</small></span></label>`;
  body=`<p class="hint">The agent Warp Speed starts for reviews, fixes and commands. You can switch any time in Settings.</p>
   <div class="setup-choices">${card('codex','Codex',conn?.codex)}${card('cursor','Cursor',conn?.cursor)}</div>
   <label class="field-label" for="setup-model">Cursor model <small>optional · leave empty for Cursor's default</small></label>
   <input class="field" id="setup-model" name="model" value="${esc(a.model||'')}" placeholder="for example claude-opus-5-5">`;
 }else if(step===2){
  const signed=data.profile.signingKey?`Commits are signed with ${data.profile.signingFormat==='ssh'?'the SSH key':'the key'} ${data.profile.signingKey}.`:'Commit signing is not set up. Some projects require signed commits.';
  body=`<p class="hint">Agents commit and sign off as this person. It comes from your git config; change it here if Warp Speed should use something else. Your git config is not changed.</p>
   <label class="field-label" for="setup-name">Name</label><input class="field" id="setup-name" name="name" value="${esc(a.name||'')}" placeholder="Your Name" required>
   <label class="field-label" for="setup-email">Email</label><input class="field" id="setup-email" name="email" type="email" value="${esc(a.email||'')}" placeholder="you@example.com" required>
   <p class="hint">${icon(data.profile.signingKey?'shield':'alert')}${esc(signed)}${data.profile.signingKey?'':' <code>git config --global gpg.format ssh</code> <code>git config --global user.signingkey ~/.ssh/id_ed25519.pub</code> <code>git config --global commit.gpgsign true</code>'}</p>
   <p class="hint">${icon('github')}GitHub: ${esc(data.gh.login||'not signed in')}. Forks and author filters use this login.</p>`;
 }else if(step===3){
  body=`<p class="hint">The folder that holds your clones. Warp Speed looks here for an existing checkout of each project, and otherwise clones one into its own data folder.</p>
   <label class="field-label" for="setup-checkouts">Checkout folder</label><input class="field" id="setup-checkouts" name="checkouts" value="${esc(a.checkouts||'')}" placeholder="/Users/you/code">
   <p class="hint">${data.profile.checkoutsExists||a.checkouts!==data.profile.checkouts?'':`${icon('alert')}This folder does not exist yet. Create it, or enter another.`}</p>
   <label class="field-label" for="setup-search-roots">Also look in <small>optional · one full path per line</small></label>
   <textarea class="field" id="setup-search-roots" name="searchRoots" rows="3" placeholder="/Users/you/src">${esc(a.searchRoots||'')}</textarea>
   <p class="hint">Other folders with clones Warp Speed should reuse. Folders that do not exist are skipped.</p>`;
 }else{
  const picked=new Set(a.projects||[]);
  body=`<p class="hint">Projects with ready-made guidance. Pick any to start with; you can add more later with Discover or Add project.</p>
   ${data.projects.length?`<ul class="bulk-list setup-projects">${data.projects.map(p=>`<li><label><input type="checkbox" name="project" value="${esc(p.id)}" ${picked.has(p.id)?'checked':''}> <strong>${esc(p.name)}</strong> <small>${esc(p.repo)}</small></label></li>`).join('')}</ul>`:'<p class="hint">No ready-made projects. Use Discover or Add project after setup.</p>'}`;
 }
 const last=step===SETUP_STEPS.length-1;
 return `<form id="setup-form" class="dialog-form setup-form" onsubmit="return false"><header class="dialog-head"><span class="dialog-icon">${icon('sparkles')}</span><div><h2 id="dialog-title">Set up Warp Speed</h2><p>Five quick steps so Warp Speed works as you.</p></div></header>
  ${stepper}<section class="dialog-section">${body}</section>
  ${data&&error?`<p class="error-text" role="alert">${esc(error)}</p>`:''}
  <footer class="dialog-actions">${step===0?`<button type="button" class="button ghost" data-do="setupCheck">${icon('refresh')}Check again</button>`:`<button type="button" class="button ghost" data-do="setupBack">Back</button>`}
   <button type="button" class="button primary" data-do="${last?'setupFinish':'setupNext'}" ${!data||saving?'disabled':''}>${last?(saving?'Saving…':`${icon('check')}Finish`):'Next'}</button></footer></form>`;
}
function profileCard(){
 const pr=state.profile||{},skip=(pr.skip||[]).length;
 return `<section class="panel profile-panel"><header class="panel-head"><h3>You</h3><button type="button" class="button ghost small" data-do="setupOpen">${icon('sparkles')}Run setup again</button></header>
  <dl class="settings-profile-grid">
   <div><dt>Commit identity</dt><dd>${esc(pr.name||'From git config')}<small>${esc(pr.email||'Name and email from git config')}</small></dd></div>
   <div><dt>Checkout folder</dt><dd>${esc(pr.checkouts?homePath(pr.checkouts):'Found automatically')}</dd></div>
   ${pr.searchRoots?.length?`<div><dt>Also looks in</dt><dd>${pr.searchRoots.map(r=>esc(homePath(r))).join('<br>')}</dd></div>`:''}
   ${skip?`<div><dt>Hidden projects</dt><dd>${plural(skip,'project')} left out at setup</dd></div>`:''}
  </dl>
  <p class="profile-note">Agents commit and sign off as you. Blank values use git and your GitHub sign-in.</p>
  </section>`;
}
function onboardingDialog(){
 const blocked=onboardingBlocker(),runs=state.runs.filter(r=>r.kind==='command'&&r.action==='bootstrap'),run=runs.find(r=>r.id===ui.onboardingRunId)||runs[0];
 const repo=run?runScopeName(run):'',home=String(run?.repository||'').replace('https://github.com/','').replace(/\/$/,''),added=run&&state.projects.find(p=>sameRepo({repo:home},p)&&(run.branch?p.branch===run.branch:!p.branchOf));
 return `<section class="onboarding">
  <div class="onboarding-form">
   <header><span class="step-icon">${icon('plus')}</span><div><h2 id="onboarding-title">Add a project</h2><p>Warp Speed reads the repository’s contribution policies and sets up its skills. No contributions start. A branch URL adds that branch as its own project.</p></div></header>
   <form id="onboarding-form">
    <label class="field-label" for="onboarding-repository">GitHub repository URL</label>
    <div class="input-row"><input id="onboarding-repository" class="field" type="url" required placeholder="https://github.com/owner/repository, or …/tree/branch" data-input="onboardingRepository" value="${esc(ui.onboardingRepository)}"><button class="button primary" type="submit" ${blocked?`disabled title="${esc(blocked)}"`:''}>${blocked?'Agent is busy':'Add project'}</button></div>
    ${blocked?`<p class="hint">${icon('clock')}${esc(blocked)}</p>`:''}
    <p class="hint">${icon('shield')}Uses your local ${AGENT_NAMES[selectedAgent()]} sign-in. Existing project skills are refreshed, not replaced blindly.</p>
    ${ui.onboardingError?`<p class="error-text" role="alert">${esc(ui.onboardingError)}</p>`:''}
   </form>
  </div>
  ${run?`<div class="onboarding-progress">
   <div class="row-between"><strong>${esc(repo||'Onboarding')}</strong>${badge(runState(run)[0],runState(run)[1])}</div>
   ${run.error?`<p class="error-text">${esc(run.error)}</p>`:''}
   <span class="field-label">Agent log</span>
   <pre class="log">${esc(run.output||'Reading repository guidance…')}</pre>
   <div class="row-actions">${run.status==='running'?`<button class="button ghost" data-do="stopRun" data-id="${esc(run.id)}">${icon('stop')}Stop</button>`:''}${added?`<button class="button primary" data-do="onboardingProject" data-id="${esc(added.id)}">Open ${esc(added.name)} ${icon('arrow')}</button>`:run.status==='completed'?'<p class="hint">No project was discovered. Read the report for blockers.</p>':''}
   ${runs.length>1?themedPick({id:'onboarding-history',change:'onboardingRun',label:'Recent onboarding',value:run.id,small:true,options:runs.map(r=>({value:r.id,label:`${runScopeName(r)} · ${runStatus(r.status)[0]}`}))}):''}</div>
  </div>`:`<div class="onboarding-progress empty">${icon('gem')}<p>The setup report streams here. The project card appears once its skills are discovered.</p></div>`}
 </section>`;
}

/* ───────────────────────── Workspace ───────────────────────── */

function workspacePage(){
 if(!loaded)return loadingBlock('Loading workspace…');
 const p=project();
 return p?projectWorkspace(p):allProjectsWorkspace();
}
// The meter, project picker and tab buttons stay mounted when only the selected panel changes.
function drawWorkspace(main,next,previous){
 if(!previous){
  main.innerHTML=`<div style="display:contents">${next.header}</div><div style="display:contents">${next.tabs}</div>
  <div id="workspace-panel" role="tabpanel">${next.body}</div><div style="display:contents">${next.dock||''}</div>`;
 }else{
  if(next.header!==previous.header)main.children[0].innerHTML=next.header;
  if(next.tabs!==previous.tabs)main.children[1].innerHTML=next.tabs;
  main.children[2].innerHTML=next.body;
  if(next.dock!==previous.dock)main.children[3].innerHTML=next.dock||'';
 }
 const tabId='tab-'+ui.tab,tabBar=main.children[1];
 const selected=tabBar.querySelector('[aria-selected="true"]'),tab=document.getElementById(tabId);
 if(selected!==tab){
  if(selected){selected.setAttribute('aria-selected','false');selected.tabIndex=-1;}
  if(tab){tab.setAttribute('aria-selected','true');tab.tabIndex=0;}
 }
 main.children[2].setAttribute('aria-labelledby',tabId);
}
function workspaceTabs(prCount,p=null){
 const shown=liveTargets(p,true),live=shown.filter(e=>e.motion).length,landed=shown.filter(e=>e.landing).length;
 // The issue's own path first (Triage hands a candidate to Launch, Launch hands its PR to Live and Pull requests), then
 // the two views that stand apart from it.
 const merged=mergedWeekCount(p);
 const active=activeRuns(),running=p?issueRuns(p,active):[];
 const triaging=running.some(r=>r.issueTask==='discover'),launchable=p&&!triaging?goodToLaunch(p).good.length:0;
 const triageNow=triaging?'triaging':launchable?`${launchable} to launch`:'';
 // A Launch whose PR is out is Goal fixing it in Live, so Research is no longer launching it.
 const launchRun=running.find(r=>r.issueTask!=='discover'&&!(r.issueTask==='implement'&&r.prIds?.length)),launchNow=launchRun?(launchRun.issueTask==='assess'?'researching':'launching'):'';
 const reviewing=p&&reviewRuns(p,active).length;
 const asked=p?reviewRequestsFor(p).length:0;
 if(!p||p.provider==='github')loadAssigned(receiptScope(p));
 const mine=assigned.get(receiptScope(p))?.data;
 const tabs=[['assigned','inbox','Issues',mine?mine.total:''],...p?[['triage','search','Triage',triageNow]]:[],p?['issues','book','Research',launchNow]:['issues','rocket','Launch',launchNow]];
 const liveNote=[live&&`${live} in motion`,landed&&`${landed} landed`].filter(Boolean).join(' · ');
 tabs.push(['prs','pr','Pull requests',prCount]);
 if(shown.length||ui.tab==='live')tabs.push(['live','activity','Journey',shown.length||'']);
 if(p?.provider==='github')tabs.push(['map','compass','Map','']);
 if(p&&reviewsOn(p))tabs.push(['review','eye','Review',reviewing?'reviewing':asked||'']);
 if(p){const on=(state.schedules||[]).filter(x=>x.projectId===p.id&&!x.paused).length;tabs.push(['schedules','clock','Schedules',on?`${on} on`:'']);}
 tabs.push(['receipt','receipt','Receipts',merged||'']);
 if(p&&!p.branchOf)tabs.push(['settings','settings','Settings',p.contributionPaused?'paused':p.repairOnly?'repair only':'']);
 const apart=p?(reviewsOn(p)?'review':'schedules'):'receipt';
 return `<div class="tabs" role="tablist" aria-label="Workspace views">${tabs.map(([key,ic,label,count])=>`${key===apart?'<span class="tabs-divider" aria-hidden="true"></span>':''}<button type="button" role="tab" id="tab-${key}" class="${key==='live'?'live-ws-tab':key==='receipt'?'receipt-ws-tab':key==='issues'?`launch-ws-tab${launchNow?' is-running':''}`:''}" aria-controls="workspace-panel" aria-selected="false" tabindex="-1" data-do="tab" data-value="${key}" ${key==='live'&&liveNote?`title="${liveNote}" aria-label="PR Journey, ${plural(shown.length,'PR')}: ${liveNote}"`:key==='issues'&&launchNow?`title="An agent is ${launchNow}" aria-label="Launch, ${launchNow} in progress"`:key==='settings'?`title="Settings${count?`: ${count}`:''}" aria-label="Settings${count?`, ${count}`:''}"`:''}>${key==='live'&&live?'<i class="jl-live-dot" aria-hidden="true"></i>':key==='issues'&&launchNow?`<span class="rocket-fly" aria-hidden="true">${icon(ic)}<i class="rocket-flame"></i></span>`:icon(ic)}${key==='settings'?'':label}${count!==''&&count!=null&&key!=='settings'?`<span class="count">${count}</span>`:''}${key==='receipt'&&merged?'<span class="sr-only"> landed in the last 7 days</span>':''}</button>`).join('')}</div>`;
}
/* Issues: open issues assigned to you or addressed by your PRs, with the PR that addresses each and where it stands now. A PR Warp Speed already
   tracks shows the same status as the Pull requests tab; any other linked PR shows GitHub's review and CI state. */
const assigned=new Map();
function loadAssigned(scope,fresh=false){
 const cur=assigned.get(scope);if(cur?.loading||(!fresh&&cur&&(cur.data||cur.error)))return;
 assigned.set(scope,{...cur,loading:true});if(fresh)render();
 api(`/api/issues/assigned?project=${encodeURIComponent(scope)}${fresh?'&fresh=1':''}`)
  .then(data=>assigned.set(scope,{data}),e=>assigned.set(scope,{...assigned.get(scope),loading:false,error:e.message}))
  .finally(()=>{if(ui.page==='workspace')render();});
}
function assignedRowStatus(issue){
 const s=assignedStatus(issue),tracked=s.pr&&state.prs.find(x=>x.url===s.pr.url);
 if(tracked&&tracked.state==='OPEN'){const st=currentPRStatus(tracked);return {...s,label:st.label,tone:st.tone,tracked};}
 return {...s,tracked};
}
function assignedRow(issue,all){
 const s=assignedRowStatus(issue),pr=s.pr,others=(issue.prs||[]).filter(x=>x!==pr);
 const prLink=pr?`<a class="assigned-pr" href="${esc(pr.url)}" target="_blank" rel="noopener noreferrer" title="${esc(pr.mentioned?`${pr.title}. This PR mentions the issue but does not link it with a closing keyword, so merging it will not close the issue.`:pr.title)}">${icon(pr.state==='MERGED'?'merge':'pr')}#${pr.number}${pr.author&&pr.author!==assigned.get(receiptScope())?.data?.login?` <span class="muted">by @${esc(pr.author)}</span>`:''}</a>`:'';
 return `<div class="pr-row assigned-row" role="listitem">
  <div class="pr-main">
   <a class="pr-title" href="${esc(issue.url)}" target="_blank" rel="noopener noreferrer">${esc(issue.title)}</a>
   <div class="pr-meta"><span>#${issue.number}</span>${issue.assigned===false?'<span class="tag tone-muted" title="Not assigned to you. Your PR closes or mentions it.">From your PR</span>':''}${all?`<span>${esc(projectNameByRepo(issue.repo))}</span>`:''}${issue.labels.slice(0,3).map(l=>`<span class="tag tone-muted">${esc(l)}</span>`).join('')}<span>updated ${relative(issue.updatedAt)}</span>${others.length?`<span title="${esc(others.map(x=>`#${x.number} ${x.state.toLowerCase()}`).join(', '))}">+${plural(others.length,'other PR')}</span>`:''}</div>
  </div>
  <div class="pr-signals">${prLink}${badge(s.label,s.tone)}${s.tracked?`<button class="link-button" data-do="prDetail" data-id="${esc(s.tracked.id)}">Details</button>`:''}</div>
 </div>`;
}
function assignedWorkspace(p=null){
 if(p&&p.provider!=='github')return emptyState('inbox','GitHub only','Your issues are read from GitHub. GitLab tracking is not connected for this project.');
 const scope=receiptScope(p),cur=assigned.get(scope);loadAssigned(scope);
 if(!cur?.data)return cur?.error?emptyState('alert','Could not load your issues',esc(cur.error),'<button class="button ghost" data-do="assignedRefresh">'+icon('refresh')+'Try again</button>'):loadingBlock('Reading your issues from GitHub…');
 const items=cur.data.items,withPR=items.filter(i=>mainPR(i)),without=items.filter(i=>!mainPR(i));
 const rows=ui.assignedFilter==='no-pr'?without:ui.assignedFilter==='pr'?withPR:items;
 const more=cur.data.total>items.length?`<p class="hint pad">Showing the ${items.length} most recently updated of ${cur.data.total}.</p>`:'';
 return `<section class="panel pr-panel">
  <div class="list-toolbar">
   ${segmented('assignedFilter',[['all','All',items.length],['pr','With a PR',withPR.length],['no-pr','No PR yet',without.length]],ui.assignedFilter)}
   <span class="toolbar-spacer"></span>
   <span class="hint">${cur.data.at?`Checked ${relative(cur.data.at)}`:''}</span>
   <button class="button ghost small" data-do="assignedRefresh" ${cur.loading?'disabled':''}>${icon('refresh',cur.loading?'spin':'')}Refresh</button>
  </div>
  ${cur.error?`<p class="error-text pad">${esc(cur.error)}</p>`:''}
  <div class="pr-list" role="list">${rows.map(i=>assignedRow(i,!p)).join('')||emptyState('inbox',items.length?'Nothing in this view':'No open issues for you',items.length?'Try another filter.':`GitHub shows no open issues assigned to you or addressed by your PRs${p?` in ${esc(p.name)}`:' in your projects'}.`)}</div>
  ${more}
 </section>`;
}
function liveWorkspace(p=null){
 return journeyLive({compact:true,project:p})||emptyState('activity','No open pull requests',`Live shows every open PR${p?` in ${esc(p.name)}`:' in your projects'} at its real stage, with PRs in motion first. It fills in when a PR is open.`,`<button class="button ghost" data-do="tab" data-value="prs">${icon('left')}Back to pull requests</button>`);
}
/* Receipt: your merged PRs, printed by the MERGE-O-MATIC 40 (receipt-ui.js). This page supplies the data, the
   dialog and the toast. */
// Mirrors validRange in receipt-ui.js, which loads later than the route is read. "year:2025" is a past calendar year.
const RECEIPT_RANGES={week:'Week',month:'Month',quarter:'Quarter',year:'Year',all:'All'};
const receiptRangeOk=r=>Object.hasOwn(RECEIPT_RANGES,r)||/^year:\d{4}$/.test(r||'')&&Number(r.slice(5))>=2008&&Number(r.slice(5))<=new Date().getFullYear();
let receiptUI=null,receiptMissing=false;
import('./receipt-ui.js').then(m=>{receiptUI=m.createReceiptUI(receiptHost());},()=>{receiptMissing=true;}).finally(()=>{if(ui.page==='workspace')render();});
function receiptHost(){
 return {
  icon,storage:localStorage,reducedMotion,makeContext:audioContext,recordAudio:target=>music.attach(target),
  chrome:{open:(html,opts)=>openModal(html,opts),refresh:refreshModal,close:()=>{if(modal.open)modal.close();},isOpen:()=>modal.open,
   onClose:fn=>modal.addEventListener('close',fn),query:sel=>modal.querySelector(sel),toast},
  getRange:()=>ui.receiptRange,setRange:r=>{ui.receiptRange=r;writeRoute(true);},
  scope:()=>{const p=project();return p&&p.provider!=='github'?null:receiptScope(p);},
  active:()=>ui.page==='workspace'&&ui.tab==='receipt',
  requestRender:()=>{if(ui.page==='workspace')render();},
  todayCount:()=>mergedWeekCount(project()),
  async fetchMerged({range,since,until,scope,signal}){
   const q=new URLSearchParams({project:scope,since});if(until)q.set('until',until);
   const r=await fetch('/api/merged?'+q,{signal});
   let json={};try{json=await r.json();}catch{}
   if(r.status===404&&json.error==='Endpoint not found.')throw Object.assign(new Error('This page is newer than the local server. Restart the server to load receipts.'),{restart:true});
   // A server from before the All range rejects since=all as a bad start time.
   if(range==='all'&&!json.input&&/valid start time/i.test(json.error||''))throw Object.assign(new Error('This register predates the All range. Restart the local server.'),{restart:true});
   if(json.input)throw Object.assign(new Error(json.error),{input:true});
   if(!r.ok||!Array.isArray(json.items))throw new Error(json.error||'GitHub could not be reached.');
   return json;
  },
  store:(data,lib)=>{const p=project();return lib.storeIdentity(p,data?.repos?.length??(p?1:state.projects.filter(x=>x.provider==='github'&&x.queueTracked!==false).length));},
  title:()=>project()?.name,
  contributor:data=>data?.login||connections.github?.login||'',
  repoLabel:projectNameByRepo,
  grouped:()=>!project(),
  background:()=>getComputedStyle(document.documentElement).getPropertyValue('--bg')
 };
}
const receiptScope=(p=project())=>p?.id||'all';
function mergedWeekCount(p){
 const hit=receiptUI?.count('week',receiptScope(p));
 if(hit!=null)return hit;
 const now=new Date(),since=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6).getTime(),login=connections.github?.login;
 const repos=new Set((p?[p]:state.projects.filter(x=>x.queueTracked!==false)).map(x=>x.repo.toLowerCase()));
 return state.prs.filter(pr=>Date.parse(landedAt(pr))>=since&&(p?inProject(pr,p):repos.has(pr.repo.toLowerCase()))&&(!login||!pr.author?.login||pr.author.login===login)).length;
}
function receiptMount(){
 if(ui.page!=='workspace'||!loaded)return;
 const tab=document.querySelector('.tabs .receipt-ws-tab[aria-selected="true"]'),row=tab?.parentElement;
 if(row&&tab.offsetLeft+tab.offsetWidth>row.scrollLeft+row.clientWidth)row.scrollLeft=tab.offsetLeft+tab.offsetWidth-row.clientWidth;
 if(!receiptUI)return;
 const p=project();if(p&&p.provider!=='github')return;
 if(ui.tab==='receipt'||state.syncStatus?.kind!=='rate-limit')receiptUI.load('week');
 if(ui.tab==='receipt'&&ui.receiptRange!=='week')receiptUI.load(ui.receiptRange);
}
const codemaps=new Map();
const MAP_DAYS=[['7','7 days'],['30','30 days'],['90','90 days']];
const mapDays=()=>Number(ui.mapDays)||30;
const CHURN_DAYS=[['30','30 days'],['90','90 days'],['180','180 days']];
const churnDays=()=>Number(ui.churnDays)||90;
// Every contributor's commits on the default branch, not only yours: read from history, kept for an hour on the server.
function loadChurn(p,days){
 const cm=mapEntry(p);cm.churn=cm.churn||{};
 if(cm.churn[days])return cm.churn[days];
 const next={loading:true};cm.churn[days]=next;
 api(`/api/projects/${encodeURIComponent(p.id)}/codemap/churn?days=${days}`).then(r=>{next.data=r;}).catch(e=>{next.error=e.message;}).finally(()=>{next.loading=false;render();});
 return next;
}
const mapEntry=p=>{if(!codemaps.has(p.id))codemaps.set(p.id,{sets:{}});return codemaps.get(p.id);};
function loadCodemap(p,fresh=false){
 const cm=mapEntry(p);if(cm.loading)return;
 cm.loading=true;cm.error='';
 api(`/api/projects/${encodeURIComponent(p.id)}/codemap${fresh?'?fresh=1':''}`)
  .then(map=>{if(cm.map?.sha!==map.sha||cm.map?.version!==map.version){for(const [k,v] of Object.entries(cm.sets))if(v.sha!==map.sha)delete cm.sets[k];cm.map=map;cm.ix=indexMap(map);}})
  .catch(e=>{cm.error=e.message;}).finally(()=>{cm.loading=false;render();});
}
// Your PRs with every file each one changes, placed on today's main by the server. Landed PRs load only when asked for.
function loadMapPRs(p,set,days,id=''){
 const cm=mapEntry(p),key=set==='landed'?`landed:${days}`:set==='pr'?`pr:${id}`:'open';
 if(cm.sets[key])return cm.sets[key];
 const next={loading:true};cm.sets[key]=next;
 api(`/api/projects/${encodeURIComponent(p.id)}/codemap/prs?set=${set}${set==='landed'?`&days=${days}`:''}${set==='pr'?`&id=${encodeURIComponent(id)}`:''}`)
  .then(r=>{next.prs=r.prs;next.total=r.total;next.sha=r.sha;if(r.sha!==cm.map?.sha){cm.loading=false;loadCodemap(p);}}).catch(e=>{next.error=e.message;}).finally(()=>{next.loading=false;render();});
 return next;
}
const sameRepo=(x,p)=>String(x.repo||'').toLowerCase()===p.repo.toLowerCase();
const mapOpenPRs=p=>state.prs.filter(x=>sameRepo(x,p)&&x.state==='OPEN'&&!offLine(x,p));
const mapLandedPRs=(p,days)=>state.prs.filter(x=>sameRepo(x,p)&&!offLine(x,p)&&x.state==='MERGED'&&x.mergedAt&&Date.parse(x.mergedAt)>=Date.now()-days*864e5).sort((a,b)=>String(b.mergedAt).localeCompare(String(a.mergedAt)));
// What the cloud shows right now, and the PR records with their files that it needs.
function mapState(p,cm){
 const days=mapDays(),open=loadMapPRs(p,'open'),view=ui.mapView||'main';
 const landed=view==='landed'?loadMapPRs(p,'landed',days):cm.sets[`landed:${days}`]||null;
 if(view==='tests')return {view,prs:[]};
 if(view==='churn'){const c=loadChurn(p,churnDays());return {view,churn:c,prs:[]};}
 const onLine=xs=>(xs||[]).filter(x=>!offLine(state.prs.find(y=>y.id===x.id)||{baseRefName:x.base,repo:p.repo},p));
 if(view==='open')return {view,set:open,prs:onLine(open.prs)};
 if(view==='landed')return {view,set:landed,prs:onLine(landed?.prs)};
 if(view==='pr'){
  // A PR already read with its set is used as is; any other one Live lists (a closed PR, an older landing) is read alone.
  let set=[open,landed].find(x=>x?.prs?.some(y=>y.id===ui.mapPR))||null;
  if(!set&&ui.mapPR&&!open.loading)set=loadMapPRs(p,'pr',0,ui.mapPR);
  const pr=set?.prs?.find(x=>x.id===ui.mapPR)||null;return {view:pr?'pr':'main',want:'pr',pr,set:set||open,prs:pr?[pr]:[]};}
 return {view:'main',prs:open.prs||[]};
}
function codemapMount(){
 const host=document.getElementById('codemap-host'),p=project(),cm=p&&codemaps.get(p.id);
 if(!host||!cm?.map)return;
 const v=mapState(p,cm);
 mountCodeMap(host,{map:cm.map,ix:cm.ix,prs:v.prs,view:v.view,pr:v.pr,radius:ui.mapRadius!==false,churn:v.churn?.data||null,focus:ui.mapFocus||null,pick:ui.mapPick&&cm.ix.at.has(ui.mapPick)?ui.mapPick:null,onPick:id=>{ui.mapPick=id;render();}});
}
const ghPath=path=>path.split('/').map(encodeURIComponent).join('/');
const mapLink=(map,path,line,label)=>`<a class="codemap-gh" href="https://github.com/${esc(map.repo)}/${map.grain==='folder'&&!line?'tree':'blob'}/${esc(map.sha)}/${esc(ghPath(path))}${line?`#L${line}`:''}" target="_blank" rel="noreferrer">${label||`<code>${esc(path)}</code>`}${icon('external')}</a>`;
// A file as its name with the folder after it, dimmed, on one line; the full path is in the tooltip.
const mapNode=(id,extra='',note='')=>{const k=id.lastIndexOf('/'),name=id.slice(k+1),dir=k>0?id.slice(0,k):'';
 return `<button type="button" class="codemap-node" data-do="mapPick" data-id="${esc(id)}" title="${esc(id)}">${extra}<span class="codemap-name">${esc(name)}</span>${dir?`<span class="codemap-dir">${esc(dir)}</span>`:''}${note?`<small class="codemap-note">${note}</small>`:''}</button>`;};
// Each view opens with the question it answers, the answer in one line, and what the colors mean.
const mapAsk=(q,answer,keys)=>`<div class="codemap-ask"><small>${q}</small><strong>${answer}</strong>${keys?.length?`<div class="codemap-swatches" role="group" aria-label="Light up on the map">${keys.map(([c,l])=>`<button type="button" class="codemap-swatch${ui.mapFocus===c?' on':''}" data-do="mapFocus" data-value="${c}" data-map-focus="${c}" aria-pressed="${ui.mapFocus===c}"><i style="background:${c};--c:${c}"></i><span>${l}</span></button>`).join('')}</div><p class="codemap-hint">Point at a color to light up just those files; click to keep it lit.</p>`:''}</div>`;
const mapBadge=(n,color)=>`<i class="codemap-hop"${color?` style="--hop:${color}"`:''}>${n}</i>`;
// A short list of files with the rest one click away.
function mapRows(key,xs,row,first=6){
 if(!xs.length)return '';
 const head=`<div class="codemap-rows">${xs.slice(0,first).map(row).join('')}</div>`;
 return xs.length>first?head+mapDisc(key,`${xs.length-first} more`,`<div class="codemap-rows">${xs.slice(first,first+200).map(row).join('')}${xs.length>first+200?`<p class="muted">and ${xs.length-first-200} more</p>`:''}</div>`):head;
}
const mapDisc=(key,label,body,open=ui.mapDisc?.has(key))=>`<div class="codemap-disc${open?' open':''}"><button type="button" class="codemap-disc-head" data-do="mapDisc" data-key="${esc(key)}" aria-expanded="${!!open}">${icon('right')}<span>${label}</span></button>${open?`<div class="codemap-disc-body">${body}</div>`:''}</div>`;
const KIND_SHORT={'other-base':'on another branch','new':'not on main yet',removed:'deleted',gone:'no longer on main','not-source':'not code',vendored:'vendored','too-large':'over 1 MB',after:'landed after this map was read',missing:'not found on main'};
const KIND_LABEL={'other-base':'Targets another branch, not the one this map reads',after:'Landed after this map\'s main was read. Refresh the map',map:'On the map','new':'Added by this PR, not on main yet','not-source':'Not code: docs, config, workflows, data',vendored:'Vendored code or type declarations','too-large':'Over 1 MB, so not read',removed:'Deleted by this PR',gone:'No longer on main',missing:'Not found on main'};
const KIND_ORDER=['other-base','after','map','new','removed','gone','not-source','vendored','too-large','missing'];
function mapFiles(map,pr,kinds,key){
 const prFiles=`${pr.url}/files`;
 return KIND_ORDER.filter(k=>kinds[k]?.length).map(k=>mapDisc(`${key}:${k}`,`${esc(KIND_LABEL[k])} <em>${kinds[k].length}</em>`,
  `<ul class="codemap-list">${kinds[k].slice(0,60).map(f=>`<li>${k==='map'?mapNode(f.node,f.removing?'<i class="codemap-tag">deletes</i>':''):`<a class="codemap-gh" href="${esc(prFiles)}" target="_blank" rel="noreferrer"><code>${esc(f.path)}</code>${icon('external')}</a>`}${f.prev?`<small class="muted">was ${esc(f.prev)}</small>`:''}</li>`).join('')}${kinds[k].length>60?`<li class="muted">and ${kinds[k].length-60} more</li>`:''}</ul>`)).join('');
}
function mapCheck(map){
 const c=map.coverage;if(!c)return '';
 const pct=c.local?(100*c.followed/c.local).toFixed(1):'100';
 const body=`<p>Read <b>${map.sourceFiles.toLocaleString()}</b> source files at main <a class="codemap-gh" href="https://github.com/${esc(map.repo)}/tree/${esc(map.sha)}" target="_blank" rel="noreferrer"><code>${esc(map.sha.slice(0,10))}</code>${icon('external')}</a>. Left out: ${map.vendored||0} vendored files or type declarations${map.large?.length?`, ${map.large.length} over 1 MB`:''}.</p>
  <p>Imports inside the repository: <b>${c.followed.toLocaleString()}</b> of <b>${c.local.toLocaleString()}</b> followed (${pct}%).${c.build?` ${c.build} of them name build output such as <code>dist/</code> and are drawn to the source file it is built from.`:''}${c.data?` ${c.data} point at data files such as JSON, which are not drawn.`:''}</p>
  ${c.missed?`<p><b>${c.missed}</b> could not be followed, most often a path written in a string that a script runs from another folder:</p><ul class="codemap-list">${c.missed_samples.slice(0,25).map(([f,l,s])=>`<li>${mapLink(map,f,l,`<code>${esc(f)}:${l}</code>`)}<small class="muted">${esc(s)}</small></li>`).join('')}${c.missed>25?`<li class="muted">and ${c.missed-25} more</li>`:''}</ul>`:''}
  <p>${c.external.toLocaleString()} imports of packages and the standard library are not drawn.</p>
  <p>Comments and code inside template strings are not read as imports. Click any file to check a line yourself: each import links to the line it was read from on GitHub, at this commit.</p>`;
 return mapDisc('check',`${icon('shield')}How this map was checked <em>${pct}% of imports followed</em>`,body);
}
function mapPickPanel(map,ix,id,view){
 const i=ix.at.get(id),d=map.nodes[i],L=(a,b)=>ix.line.get(`${a}>${b}`);
 const list=(title,xs,line)=>`<h5>${title} (${xs.length})</h5>${xs.length?`<ul class="codemap-list">${xs.slice(0,12).map(j=>`<li>${mapNode(map.nodes[j].id)}${line(j)?mapLink(map,line(j)[0],line(j)[1],`line ${line(j)[1]}`):''}</li>`).join('')}${xs.length>12?`<li class="muted">and ${xs.length-12} more</li>`:''}</ul>`:'<p class="muted">None</p>'}`;
 let why='';
 if(view?.hop?.get(i)>0){const ch=chainOf(view,i);why=`<h5>Why it is in the blast radius</h5><ol class="codemap-chain">${ch.slice(0,-1).map((a,k)=>`<li>${mapNode(map.nodes[a].id)} imports ${mapNode(map.nodes[ch[k+1]].id)}${L(a,ch[k+1])?mapLink(map,map.nodes[a].id,L(a,ch[k+1]),`line ${L(a,ch[k+1])}`):''}</li>`).join('')}</ol><p class="muted">The last file is one this PR changes.</p>`;}
 return `<div class="codemap-pick"><div class="codemap-pick-head"><h4><code>${esc(d.id)}</code></h4><button type="button" class="icon-button" data-do="mapPick" data-id="" aria-label="Clear selection">${icon('x')}</button></div>
  <p class="muted">${esc(d.area)} · ${d.files>1?`${d.files} files · `:''}${d.lines.toLocaleString()} lines · ${mapLink(map,d.id,0,'Open on GitHub')}</p>${why}
  ${list('Imports',ix.uses[i],j=>L(i,j)&&[d.id,L(i,j)])}${list('Imported by',ix.usedBy[i],j=>L(j,i)&&[map.nodes[j].id,L(j,i)])}</div>`;
}
/* The blast radius as how far it spreads, then the two lists a reviewer acts on: the tests worth running for the
   change, and the code that leans on it, most imported first. */
function mapRadiusBlock(map,ix,view,tr,grain){
 if(!view.reached)return `<p class="muted">Nothing on ${esc(map.branch||'main')} imports the changed ${grain}.</p>`;
 const r=testReach(map,ix),byHop=[1,2,3].slice(0,RADIUS_HOPS).map(h=>[...view.hop.values()].filter(x=>x===h).length),most=Math.max(...byHop,1);
 const code=[...view.hop].filter(([i,h])=>h>0&&!r.test[i]).map(([i])=>i).sort((a,b)=>ix.usedBy[b].length-ix.usedBy[a].length||view.hop.get(a)-view.hop.get(b));
 const hopNote=i=>`${view.hop.get(i)===1?'imports a changed file':`${view.hop.get(i)} steps away`}`;
 return `<div class="codemap-hops" role="list">${byHop.map((n,k)=>`<div role="listitem"><b>${n.toLocaleString()}</b><span class="codemap-bar"><i style="width:${Math.max(n?4:0,100*n/most)}%"></i></span><small>${k===0?'import a changed file':`${k+1} steps away`}</small></div>`).join('')}</div>
  <h5 class="codemap-h">${icon('check')}Tests that reach it <em>${tr.tests.length.toLocaleString()}</em>${tr.e2e?`<small>${tr.e2e.toLocaleString()} end to end</small>`:''}</h5>
  ${tr.tests.length?mapRows(`tests:${view.seeds.join(',')}`,tr.tests,i=>mapNode(map.nodes[i].id,mapBadge(view.hop.get(i),testReach(map,ix).test[i]===2?REACH_E2E:REACH_TEST),[view.hop.get(i)===0?'changed by this PR':'',r.test[i]===2?'end to end':''].filter(Boolean).join(' · ')),5):`<p class="muted">No test imports a changed file within ${RADIUS_HOPS} steps.</p>`}
  <h5 class="codemap-h">${icon('layers')}Code that depends on it <em>${code.length.toLocaleString()}</em></h5>
  ${code.length?mapRows(`code:${view.seeds.join(',')}`,code,i=>mapNode(map.nodes[i].id,mapBadge(view.hop.get(i)),`${hopNote(i)} · imported by ${ix.usedBy[i].length}`),5):'<p class="muted">Only tests import the changed files.</p>'}
  <p class="muted">The number on each file is how many import steps it sits from a change. Click one to see the chain, line by line.</p>
  ${view.areas.length>1?`<table class="codemap-areas"><thead><tr><th>Area</th><th>Changed</th><th>Reached</th></tr></thead><tbody>${view.areas.slice(0,8).map(a=>`<tr><td>${esc(a.name)}</td><td>${a.changed||''}</td><td>${a.reached||''}</td></tr>`).join('')}</tbody></table>`:''}`;
}
const REACH_NOTE='This follows imports, not which lines run. A test that starts the program as a separate process, loads a file only by its path, or swaps it for a mock does not count as reaching it, so some files shown as not reached are still exercised. Tests are found by folder and name: <code>test/</code>, <code>tests/</code>, <code>__tests__/</code>, <code>e2e/</code>, <code>*.test.*</code>, <code>*.spec.*</code>, <code>*_test.go</code>, <code>test_*.py</code>.';
function mapTestsPanel(map,ix,grain){
 const c=coverageView(map,ix),pct=c.source?Math.round(100*c.reached/c.source):100;
 return `${mapAsk('Which code does no test touch?',`${c.gaps.length.toLocaleString()} of ${c.source.toLocaleString()} source ${grain} (${100-pct}%)`)}<h4>Test reach</h4>
  <p><b>${c.reached.toLocaleString()}</b> of <b>${c.source.toLocaleString()}</b> source ${grain} (${pct}%) are imported by a test, directly or through other ${grain}. <b>${c.gaps.length.toLocaleString()}</b> are not.</p>
  <div class="codemap-key codemap-heat"><span><i style="background:${TESTED}"></i>Unit or integration <em>${c.unit.toLocaleString()}</em></span><span><i style="background:${E2E_ONLY}"></i>End to end only <em>${c.e2eOnly.toLocaleString()}</em></span><span><i style="background:${UNTESTED}"></i>No test <em>${c.gaps.length.toLocaleString()}</em></span><span><i style="background:${TEST_FILE}"></i>Test ${grain} <em>${c.tests.toLocaleString()}</em></span></div>
  ${c.gaps.length?`<h5 class="codemap-h">${icon('alert')}No test reaches these <em>${c.gaps.length.toLocaleString()}</em></h5><p class="muted">The most imported first: a break there spreads furthest.</p>
  ${mapRows('gaps',c.gaps,i=>mapNode(map.nodes[i].id,mapBadge(ix.usedBy[i].length,UNTESTED),`imported by ${ix.usedBy[i].length} · ${map.nodes[i].lines.toLocaleString()} lines`),8)}`:''}
  ${c.areas.length?`<table class="codemap-areas"><thead><tr><th>Area</th><th>${grain==='files'?'Files':'Folders'}</th><th>No test</th></tr></thead><tbody>${c.areas.slice(0,10).map(a=>`<tr><td>${esc(a.name)}</td><td>${a.files}</td><td>${a.untested}</td></tr>`).join('')}</tbody></table>`:''}
  <p class="muted">${REACH_NOTE}</p>`;
}
function mapChurnPanel(map,ix,set,days,grain){
 if(!set||set.loading)return `<p class="codemap-loading"><span class="spinner" aria-hidden="true"></span>Reading ${days} days of commits on ${esc(map.branch||'main')}. Only commits and folder listings are fetched, not file contents.</p>`;
 if(set.error)return `<p class="codemap-error">${icon('alert')}Could not read the history: ${esc(set.error)}</p>`;
 const h=set.data,v=churnView(map,ix,h),r=testReach(map,ix);
 const note=([i,c])=>`${map.grain==='folder'?'at least ':''}${c[1]} ${c[1]===1?'person':'people'} · imported by ${ix.usedBy[i].length}${r.test[i]?' · test':''}`;
 const row=([i,c])=>mapNode(map.nodes[i].id,mapBadge(c[0],CHURN_BADGE[v.level(c[0])]),note([i,c]));
 const labels=[`fewer than ${v.cut[2]}`,`${v.cut[2]} or more`,`${v.cut[1]} or more`,`${v.cut[0]} or more`];
 const hot=v.top[0];
 return `${mapAsk('What code changes the most?',hot?`<code>${esc(map.nodes[hot[0]].id.split('/').pop())}</code> changed ${hot[1][0]} times in ${days} days`:'Nothing changed in this window')}<h4>Churn in the last ${days} days</h4>
  <p><b>${h.commits.toLocaleString()}</b> commits by <b>${h.people}</b> ${h.people===1?'person':'people'} on <code>${esc(map.branch||'main')}</code> since ${esc(h.since)} changed <b>${v.touched.toLocaleString()}</b> ${grain} on the map. The hotter the box, the more commits changed it.</p>
  <div class="codemap-key codemap-heat">${labels.map((l,k)=>`<span><i style="background:${CHURN[k]}"></i>${esc(l)} commits</span>`).join('')}</div>
  ${v.top.length?`<h5 class="codemap-h">${icon('flame')}Changed most</h5>${mapRows('churn:top',v.top,row,8)}`:''}
  ${v.risky.length?`<h5 class="codemap-h">${icon('alert')}Changing often, no test reaches them</h5><p class="muted">Where a quiet break is most likely to land unnoticed.</p>${mapRows('churn:risky',v.risky,row,6)}`:''}
  ${v.elsewhere.length?`<h5 class="codemap-h">${icon('file')}Changed most outside the code</h5><div class="codemap-rows">${v.elsewhere.map(([path,c])=>`<a class="codemap-node" href="https://github.com/${esc(map.repo)}/commits/${esc(map.branch||'main')}/${esc(ghPath(path))}" target="_blank" rel="noreferrer" title="${esc(path)}">${mapBadge(c[0],CHURN_BADGE[v.level(c[0])])}<span class="codemap-name">${esc(path.split('/').pop())}</span><span class="codemap-dir">${esc(path.split('/').slice(0,-1).join('/'))}</span><small class="codemap-note">${c[1]} ${c[1]===1?'person':'people'}</small></a>`).join('')}</div>`:''}
  ${v.areas.length?`<table class="codemap-areas"><thead><tr><th>Area</th><th>${grain==='files'?'Files':'Folders'}</th><th>Commits</th></tr></thead><tbody>${v.areas.slice(0,8).map(a=>`<tr><td>${esc(a.name)}</td><td>${a.files}</td><td>${a.commits.toLocaleString()}</td></tr>`).join('')}</tbody></table>`:''}
  <p class="muted">Counts every non-merge commit on ${esc(map.branch||'main')}, by anyone. A file that was renamed counts only under its current name, and only from the rename on. A commit that touches a file once counts once, however many lines it changed.</p>`;
}
const mapTopFolders=map=>new Set(map.nodes.map(d=>d.id.includes('/')?d.id.split('/')[0]:'(root)'));
function mapWorkspace(p){
 if(!p)return emptyState('compass','Pick a project','The map draws one project\'s code at a time.');
 const cm=mapEntry(p);
 if(!cm.map&&!cm.error){if(!cm.loading)loadCodemap(p);return loadingBlock(`Reading ${p.repo} main and tracing its imports. The first map takes about a minute.`);}
 if(!cm.map)return emptyState('alert','Could not draw the map',esc(cm.error),`<button type="button" class="button ghost" data-do="mapRefresh">${icon('refresh')}Try again</button>`);
 const {map,ix}=cm,v=mapState(p,cm),days=mapDays(),grain=map.grain==='folder'?'folders':'files';
 const openList=mapOpenPRs(p),landedList=mapLandedPRs(p,days);
 const shown=ui.mapView||'main';
 const head=`<div class="codemap-head"><div><h3>${esc(p.repo)} ${esc(map.branch||'main')}</h3><p class="muted">${map.nodes.length.toLocaleString()} ${grain} · ${map.edges.length.toLocaleString()} imports · <code>${esc(map.sha.slice(0,10))}</code> · checked ${relative(map.checkedAt)}</p></div>
  ${segmented('mapView',[['main','Repo'],['pr','PR impact'],['open','Overlaps',openList.length],['landed','My landed',landedList.length],['tests','Untested'],['churn','Hotspots']],shown)}${shown==='landed'?segmented('mapDays',MAP_DAYS,String(days)):shown==='churn'?segmented('churnDays',CHURN_DAYS,String(churnDays())):''}
  <button type="button" class="button ghost compact" data-do="mapRefresh"${cm.loading?' disabled':''}>${icon('refresh')}${cm.loading?'Refreshing':'Refresh'}</button></div>`;
 const live=liveEntries(p,{all:true});
 const pickAttrs=e=>`data-do="mapPR" data-value="${esc(e.pr.id)}"`;
 const chips=`<div class="jl-picker codemap-chips" role="group" aria-label="PRs">${live.map(e=>livePick(e,shown==='pr'&&ui.mapPR===e.pr.id,pickAttrs(e))).join('')}</div>`;
 let side='',loading=v.set?.loading?`<p class="codemap-loading"><span class="spinner" aria-hidden="true"></span>Reading each PR's files from GitHub. Landed PRs are read once and kept.</p>`:'';
 const err=v.set?.error?`<p class="codemap-error">${icon('alert')}Could not read the PRs: ${esc(v.set.error)}</p>`:'';
 const radius=ui.mapRadius!==false;
 if(v.view==='pr'){
  const pr=v.pr,view=prView(map,ix,pr.files,{radius}),landed=pr.state==='MERGED';
  const read=pr.files.length,listed=pr.changedFiles;
  const tr=testsFor(map,ix,view);
  side=`${mapAsk('What could this PR break?',!view.changed?'Nothing on the map: it changes no source file here':radius?(view.reached?`${(view.reached-tr.tests.length).toLocaleString()} ${grain} of code and ${tr.tests.length.toLocaleString()} ${tr.tests.length===1?'test':'tests'} depend on its changes`:'Nothing imports the files it changes'):`${view.changed} ${view.changed===1?grain.slice(0,-1):grain} changed`,[[CHANGED,`changed by the PR <em>${view.changed}</em>`],...(radius?[[REACHED,`code that imports a change <em>${(view.reached-tr.tests.length).toLocaleString()}</em>`],[REACH_TEST,`unit or integration test <em>${(tr.tests.length-tr.e2e).toLocaleString()}</em>`],...(tr.e2e?[[REACH_E2E,`end-to-end test <em>${tr.e2e.toLocaleString()}</em>`]]:[])]:[])])}<h4><a href="${esc(pr.url)}" target="_blank" rel="noreferrer">#${pr.number}</a> ${esc(pr.title)}</h4>
  <p class="muted">${map.branch&&pr.base&&pr.base!==map.branch?`${landed?`Landed on <code>${esc(pr.base)}</code> ${relative(pr.mergedAt)}`:`Targets <code>${esc(pr.base)}</code>`}. This map reads <code>${esc(map.branch)}</code>, so its files are listed but not placed.`:landed?`Landed ${relative(pr.mergedAt)}. Drawn on today's ${esc(map.branch||'main')}, which may have moved since it merged.`:`${pr.state==='CLOSED'?'Closed without merging':pr.isDraft?'Draft':'Open'} at <code>${esc(String(pr.head||'').slice(0,10))}</code>, drawn on today's ${esc(map.branch||'main')}.`}</p>
  <p class="codemap-count">${listed!=null?`GitHub lists <b>${listed}</b> changed ${listed===1?'file':'files'}; Warp Speed read <b>${read}</b>.${listed!==read?` <span class="codemap-warn">${icon('alert')}The counts differ, so this view may be missing files.</span>`:''}`:`Warp Speed read <b>${read}</b> changed files from GitHub.`}${pr.error?` <span class="codemap-warn">${esc(pr.error)}</span>`:''}</p>
  <div class="codemap-key"><span><i style="background:${CHANGED}"></i><b>${view.changed}</b> changed ${view.changed===1?grain.slice(0,-1):grain} on the map</span></div>
  ${tr.sourceSeeds.length?(tr.untested.length?`<p class="codemap-warn">${icon('alert')}No test imports ${tr.untested.length===tr.sourceSeeds.length?(tr.untested.length===1?'the changed file':`any of the ${tr.untested.length} changed files`):`${tr.untested.length} of the ${tr.sourceSeeds.length} changed files`}, directly or through other files.</p>${mapRows(`untested:${pr.id}`,tr.untested,i=>mapNode(map.nodes[i].id,mapBadge('!',UNTESTED)),4)}`:`<p class="codemap-ok">${icon('check')}Tests import every changed source file, directly or through other files.</p>`):''}
  ${mapFiles(map,pr,view.kinds,`pr:${pr.id}`)}
  <label class="switch-row codemap-switch"><input type="checkbox" data-change="mapRadius"${radius?' checked':''}><span class="switch" aria-hidden="true"></span><span><strong>Blast radius</strong><small>Files that import a changed file, up to ${RADIUS_HOPS} steps away</small></span></label>
  ${radius?mapRadiusBlock(map,ix,view,tr,grain):''}`;
  if(ui.mapPick&&ix.at.has(ui.mapPick))side+=mapPickPanel(map,ix,ui.mapPick,view);
 }else if(v.want==='pr'){
  side=loading||err||'<p class="muted">Pick a PR above.</p>';
 }else if(v.view==='open'){
  const prs=v.prs,o=overlapView(map,ix,prs);
  side=loading||err||(prs.length?`${mapAsk('Do my open PRs change the same files?',o.shared?`Yes: ${o.shared.toLocaleString()} ${o.shared===1?grain.slice(0,-1):grain} changed by two or more`:prs.length>1?'No, none of them share a file':'Only one PR is open')}<h4>${prs.length} open ${prs.length===1?'PR':'PRs'}</h4><p>Each PR in its own color. White boxes are ${grain} two or more of them change: whichever lands second has to rebase over the first.</p>
  <ul class="codemap-list">${prs.map((x,k)=>`<li class="codemap-legend-row"><i style="background:${PR_COLORS[k%PR_COLORS.length]}"></i><b>#${x.number}</b> ${seedsOf(ix,x.files).length} on the map, ${x.files.length} changed</li>`).join('')}</ul>
  ${o.pairs.length?`<h5>Overlaps</h5><ul class="codemap-list">${o.pairs.slice(0,8).map(r=>`<li><b>#${prs[r.prs[0]].number} and #${prs[r.prs[1]].number}</b> both change ${r.nodes.slice(0,3).map(i=>mapNode(map.nodes[i].id)).join('')}${r.nodes.length>3?`<small class="muted">and ${r.nodes.length-3} more</small>`:''}</li>`).join('')}</ul>`:'<p class="muted">No two open PRs change the same file.</p>'}`:`<p class="muted">You have no open PRs in ${esc(p.repo)}.</p>`);
  if(ui.mapPick&&ix.at.has(ui.mapPick))side+=mapPickPanel(map,ix,ui.mapPick);
 }else if(v.view==='landed'){
  const prs=v.prs,h=heatView(map,ix,prs),all=prs.flatMap(x=>x.files),kinds=kindsOf(all);
  const away=prs.filter(x=>map.branch&&x.base&&x.base!==map.branch),bases=[...new Set(away.map(x=>x.base))];
  side=loading||err||(prs.length?`${mapAsk('Where did my landed work go?',`${h.files.toLocaleString()} ${grain} in ${h.areas.length} ${h.areas.length===1?'area':'areas'}${h.areas[0]?`, most in ${esc(h.areas[0].name)}`:''}`)}<h4>${prs.length} landed ${prs.length===1?'PR':'PRs'} in ${days} days</h4>${away.length?`<p class="muted">${away.length} of them landed on ${bases.map(b=>`<code>${esc(b)}</code>`).join(', ')}, not <code>${esc(map.branch)}</code>, so they are not drawn here.</p>`:''}
  <p>Together they changed <b>${h.files.toLocaleString()}</b> ${grain} still on main. The hotter the box, the more of your PRs landed in it.</p>
  <div class="codemap-key codemap-heat">${['1 PR','2 PRs','3 to 4','5 or more'].map((l,k)=>`<span><i style="background:${HEAT[k]}"></i>${l}</span>`).join('')}</div>
  ${KIND_ORDER.filter(k=>k!=='map'&&kinds[k]?.length).length?`<p class="muted">Also changed but not on the map: ${KIND_ORDER.filter(k=>k!=='map'&&kinds[k]?.length).map(k=>`${kinds[k].length} ${esc(KIND_SHORT[k])}`).join('; ')}.</p>`:''}
  ${h.top.length?`<h5>Changed most often</h5><ul class="codemap-list">${h.top.map(([i,ks])=>`<li>${mapNode(map.nodes[i].id,`<i class="codemap-hop" style="--hop:${heatColor(ks.length)}">${ks.length}</i>`)}<small class="muted">${ks.slice(0,4).map(k=>`#${prs[k].number}`).join(', ')}${ks.length>4?' …':''}</small></li>`).join('')}</ul>`:''}
  ${h.areas.length?`<table class="codemap-areas"><thead><tr><th>Area</th><th>Files</th><th>Changes</th></tr></thead><tbody>${h.areas.slice(0,8).map(a=>`<tr><td>${esc(a.name)}</td><td>${a.files}</td><td>${a.changes}</td></tr>`).join('')}</tbody></table>`:''}`:`<p class="muted">No PRs of yours landed in ${esc(p.repo)} in the last ${days} days.</p>`);
  if(ui.mapPick&&ix.at.has(ui.mapPick))side+=mapPickPanel(map,ix,ui.mapPick);
 }else if(v.view==='tests'){
  side=mapTestsPanel(map,ix,grain);
  if(ui.mapPick&&ix.at.has(ui.mapPick))side+=mapPickPanel(map,ix,ui.mapPick);
 }else if(v.view==='churn'){
  side=mapChurnPanel(map,ix,v.churn,churnDays(),grain);
  if(ui.mapPick&&ix.at.has(ui.mapPick))side+=mapPickPanel(map,ix,ui.mapPick);
 }else{
  const tops=[...mapTopFolders(map)];
  side=`${mapAsk('What is in this repository?',`${map.nodes.length.toLocaleString()} source ${grain} in ${tops.length} top folders`)}
  ${mapLanguages(map)}
  <p>Each box is a source ${grain==='files'?'file':'folder'} on ${esc(map.branch||'main')}, sized by its lines and placed inside its folder. Colors mark the main areas.</p>
  <p class="muted">Click a folder name to open it; the path above the map steps back out, and so does a right-click. Click a file to see what it imports and what imports it.</p>
  <div class="codemap-legend">${map.areas.slice(0,AREA_COLORS.length).map((a,k)=>`<span><i style="background:${AREA_COLORS[k]}"></i>${esc(a.name)} <em>${a.count}</em></span>`).join('')}${map.areas.length>AREA_COLORS.length?`<span><i style="background:#6b7390"></i>${map.areas.length-AREA_COLORS.length} smaller areas</span>`:''}</div>`;
  if(ui.mapPick&&ix.at.has(ui.mapPick))side+=mapPickPanel(map,ix,ui.mapPick);
 }
 return `<section class="codemap">${head}<div class="codemap-body"><div class="codemap-main"><div id="codemap-host" class="codemap-stage"></div></div><aside class="codemap-side">${side}${mapCheck(map)}</aside></div>${chips}</section>`;
}
const LANGS={ts:['TypeScript','#3178c6'],js:['JavaScript','#f1e05a'],py:['Python','#3572a5'],rs:['Rust','#dea584'],go:['Go','#00add8'],sh:['Shell','#89e051']};
// A file's own extension tells TypeScript from JavaScript; the map's parser reads both as one language.
const nodeLang=n=>/\.[cm]?jsx?$/i.test(n.id)?'js':/\.[cm]?tsx?$/i.test(n.id)?'ts':n.lang;
function mapLanguages(map){
 const by=new Map();for(const n of map.nodes){const k=nodeLang(n),x=by.get(k)||{files:0,lines:0};x.files+=n.files||1;x.lines+=n.lines||0;by.set(k,x);}
 const total=[...by.values()].reduce((t,x)=>t+x.lines,0)||1,rows=[...by].sort((a,b)=>b[1].lines-a[1].lines);
 const pct=x=>{const v=x.lines/total*100;return v>=1?Math.round(v):v>0?'<1':0;};
 return `<div class="codemap-langs"><h5>Languages</h5>
  <div class="codemap-langs-bar" role="img" aria-label="${esc(rows.map(([k,x])=>`${LANGS[k]?.[0]||k} ${pct(x)}%`).join(', '))}">${rows.map(([k,x])=>`<i style="width:${x.lines/total*100}%;background:${LANGS[k]?.[1]||'#6b7390'}"></i>`).join('')}</div>
  ${rows.map(([k,x])=>`<span><i style="background:${LANGS[k]?.[1]||'#6b7390'}"></i>${esc(LANGS[k]?.[0]||k)} <b>${pct(x)}%</b><em>${x.files.toLocaleString()} ${x.files===1?'file':'files'}</em></span>`).join('')}
  <p class="muted">Share of source lines on ${esc(map.branch||'main')}.</p></div>`;
}
function receiptWorkspace(p=null){
 if(p&&p.provider!=='github')return emptyState('receipt','This store only takes GitHub','Receipts read merged PRs from GitHub. GitLab tracking is not connected for this project.');
 if(receiptMissing)return emptyState('receipt','The receipt machine could not load','Restart the local server, then reload this page.');
 if(!receiptUI)return loadingBlock('Loading the receipt machine…');
 return receiptUI.html();
}
function projectWorkspace(p){
 const open=openPRs(p);
 const notices=[
  p.contributionPaused&&['topaz','alert','Contributions are paused for this project.','You can still browse PRs and fetch their status.',`<button type="button" class="button small primary" data-do="resumeContributions" data-id="${esc(p.id)}">${icon('play')}Resume contributions</button>`],
  p.repairOnly&&['sapphire','wrench','Repair only.','Existing PRs can be repaired; new contributions are disabled.'],
  p.provider==='gitlab'&&['muted','alert','GitLab tracking is not connected.','Project skills are available, but live PR tracking is GitHub-only.'],
  p.error&&['ruby','alert','Refresh failed.',esc(p.error)]
 ].filter(Boolean);
 const header=`<header class="ws-header">
  <div class="ws-identity">${projectLogo(p,'xl')}<div><h1>${esc(p.name)}</h1><p><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.repo)}${icon('external')}</a><span>·</span>${p.syncing?'Refreshing…':p.observedAt?`Checked ${relative(p.observedAt)}`:'Not synced yet'}${p.contributionLimit?`<span>·</span>${esc(slotText(p))}`:''}</p>${policyChips(p)}</div></div>
  <div class="ws-header-actions">${apiBudget()}${projectSelect('scope-select')}<button class="button ghost" data-do="projectSkills">${icon('book')}Skills</button></div>
 </header>
 ${notices.map(([tone,ic,title,text,action])=>`<div class="callout ${tone} ${action?'with-action':''}">${icon(ic)}<div><strong>${title}</strong> <span>${text}</span></div>${action?`<span class="callout-action">${action}</span>`:''}</div>`).join('')}`;
 const tabs=workspaceTabs(open.length,p);
 const body=ui.tab==='assigned'?assignedWorkspace(p):ui.tab==='triage'?triageWorkspace(p):ui.tab==='issues'?issueWorkspace(p):ui.tab==='review'&&(!p||reviewsOn(p))?reviewWorkspace(p):ui.tab==='live'?liveWorkspace(p):ui.tab==='schedules'&&p?fxSchedules(p,(n,c='')=>`<section class="panel ${c}">`):ui.tab==='receipt'?receiptWorkspace(p):ui.tab==='map'?mapWorkspace(p):ui.tab==='settings'&&p?projectSettings(p):prWorkspace(p);
 return {header,tabs,body};
}

function prWorkspace(p){
 const all=projectPRs(p),open=all.filter(pr=>pr.state==='OPEN').sort(byUpdated);
 const cutoff=Date.parse(closedSince()+'T00:00:00'),closed=all.filter(pr=>pr.state!=='OPEN'&&Date.parse(closedAt(pr))>=cutoff).sort((a,b)=>String(closedAt(b)).localeCompare(String(closedAt(a))));
 const closedReady=closedLoaded(p);
 const groups=groupPRs(open,{next:prNext}),group=id=>groups.find(g=>g.id===id).rows.map(r=>r.pr);
 const mineNow=open.filter(needsYou),waiting=group('waiting'),states=openPRStates(open),stalled=open.filter(pr=>states.get(pr.id)==='stalled');
 const rows=ui.prFilter==='you'?mineNow:ui.prFilter==='stalled'?stalled:ui.prFilter==='waiting'?waiting:ui.prFilter==='closed'?closed:groups.flatMap(g=>g.rows.map(r=>r.pr));
 // Open PRs share one table; the group a PR falls in is its Next column and the default order.
 const place=new Map(groups.flatMap((g,gi)=>g.rows.map((r,ri)=>[r.pr.id,{gid:g.id,order:gi*1e4+ri}]))),table=ui.prFilter!=='closed'&&rows.length>0;
 const items=rows.map((pr,i)=>{const at=place.get(pr.id)||{gid:'',order:1e9+i};return {pr,order:at.order,c:table&&pr.state==='OPEN'?prColumns(pr,at.gid,at.order):null};});
 const sort=ui.prSort||{},cmp=(a,b)=>typeof a==='string'?a.localeCompare(b):a-b;
 if(table&&sort.key)items.sort((a,b)=>(cmp(a.c?.keys[sort.key]??-1,b.c?.keys[sort.key]??-1)*sort.dir)||a.order-b.order);else items.sort((a,b)=>a.order-b.order);
 const selected=ui.selectedPRs.map(id=>all.find(pr=>pr.id===id)).filter(Boolean);
 const allChosen=rows.length&&rows.every(pr=>ui.selectedPRs.includes(pr.id)),someChosen=rows.some(pr=>ui.selectedPRs.includes(pr.id));
 return `<section class="panel pr-panel">
  <div class="list-toolbar">
   <label class="check-all"><input type="checkbox" id="select-all-prs" data-change="selectAll" aria-label="Select all shown PRs" ${allChosen?'checked':''} ${rows.length?'':'disabled'} data-partial="${Boolean(someChosen&&!allChosen)}"></label>
   ${segmented('prFilter',[['open','Open',open.length],['you','Needs you',mineNow.length],['stalled','Stalled',stalled.length],['waiting','Waiting on others',waiting.length],['closed','Recently closed',closedReady?closed.length:'']],ui.prFilter)}
   <span class="toolbar-spacer"></span>
   ${!selected.length&&rows.length?`<span class="hint select-hint">${icon('check')}Tick PRs to repair or explain them</span>`:''}
   ${rows.length?SHOT_BUTTON:''}
   ${ui.prFilter==='closed'?`<button class="button ghost small" data-do="loadHistory" ${ui.historyLoading?'disabled':''}>${icon('refresh',ui.historyLoading?'spin':'')}${ui.historyLoading?'Loading…':'Reload closed'}</button>`:''}
  </div>
  ${ui.historyError?`<p class="error-text pad">${esc(ui.historyError)}</p>`:''}
  ${ui.prFilter==='closed'?`<p class="hint pad">Last ${plural(ui.closedWeeks,'week')}, since ${esc(shortDay(closedSince()))}. Closed PRs can be used for Learn, Explain and Reload.</p>`:''}
  ${table?prHead():''}<div class="pr-list" role="list">${items.map(x=>workspaceRow(x.pr,{cols:x.c})).join('')||prListEmpty(p)}</div>
  ${ui.prFilter==='closed'&&closedReady?`<button class="load-more" data-do="olderClosed" ${ui.historyLoading?'disabled':''}>${ui.historyLoading?'Loading…':`Show last ${plural(ui.closedWeeks+1,'week')} · since ${esc(shortDay(closedSince(ui.closedWeeks+1)))}`}</button>`:''}
 </section>
 ${actionDock(p,selected)}`;
}
function prListEmpty(p){
 if(ui.prFilter==='closed')return emptyState('merge',ui.historyLoading?'Loading closed PRs…':closedLoaded(p)?`Nothing closed since ${shortDay(closedSince())}`:'No closed PRs loaded',closedLoaded(p)?`Show last ${plural(ui.closedWeeks+1,'week')} to look further back.`:'Load your recent closed PRs to learn from them.');
 if(ui.prFilter==='you')return emptyState('check','Nothing needs you','Every open PR is waiting on someone else, or on checks.');
 if(ui.prFilter==='waiting')return emptyState('clock','Nothing waiting on others','Every open PR has a next step for you.');
 if(ui.prFilter==='stalled')return emptyState('check','Nothing stalled','No open PR keeps hitting the same problem with nothing moving it.');
 return emptyState('pr',p.observedAt?'No open pull requests':'Not synced yet',p.observedAt?'GitHub reports no open PRs authored by you here. Find a new issue to work on.':'Refresh to read this project’s PRs from GitHub.',p.observedAt&&!p.repairOnly?'<button class="button ghost" data-do="tab" data-value="triage">'+icon('search')+'Find new issues</button>':'');
}
// Statuses that only restate CI; the CI badge beside them already says it.
const CI_STATUS=new Set(['Checks running','Checks failing','Awaiting CI approval']);
function ciBadge(pr){
 const ci=prSignals(pr).ci;
 if(ci.approvalRequired)return badge('CI needs approval','amber');
 if(ci.failed)return `<span title="${ci.passed} passed · ${ci.failed} failed">${badge(statusLine(pr),'red')}</span>`;
 if(ci.pending)return badge('Checks running','purple');
 if(ci.label==='Passed')return `<span title="${ci.passed} of ${ci.total-ci.skipped} passed${ci.skipped?` · ${ci.skipped} skipped`:''}">${badge('Checks passed','green')}</span>`;
 return badge(ci.label==='Not reported'?'No checks':ci.label==='Unavailable'?'Checks unavailable':`Checks ${ci.label.toLowerCase()}`,'muted');
}
const epicTag=e=>e?`<a class="epic-tag" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer" title="${esc(`Part of epic #${e.number}: ${e.title}`)}">${icon('layers')}Epic #${esc(e.number)}</a>`:'';
// The step the PR's next action offers, as a button beside it.
function nextActs(pr,next){
 return next.action==='repair'&&next.fromRun&&!next.running?`<span class="pr-next-acts"><button type="button" class="button small primary" data-do="retryRepair" data-id="${esc(pr.id)}" ${isBusy([pr.repo],[pr.id])?'disabled':''}>${icon('wrench')}Repair</button></span>`:next.action==='request-review'?`<span class="pr-next-acts"><button type="button" class="button small primary" data-do="openRequestReview" data-id="${esc(pr.id)}" ${isBusy([pr.repo],[pr.id])?'disabled':''} title="${pr.maintainer?'Pick reviewers and post a handoff comment':'Post a handoff comment asking for a review'}">${icon('eye')}${pr.maintainer?'Request review':'Ask for review'}</button></span>`:next.action==='rerun-gate'?`<span class="pr-next-acts"><button type="button" class="button small primary" data-do="rerunGate" data-id="${esc(pr.id)}" ${isBusy([pr.repo],[pr.id])?'disabled':''} title="Rerun the gate's failed jobs on GitHub">${icon('refresh')}Rerun</button></span>`:'';
}
function workspaceRow(pr,{cols=null}={}){
 const st=currentPRStatus(pr),next=prNext(pr),chosen=ui.selectedPRs.includes(pr.id);
 const issues=linkedIssues(pr).map(i=>`<a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer" title="${esc(i.title||(i.fromBody?'Named in the PR description':'Linked issue'))}">${i.kind==='closes'?'fixes':'advances'} #${esc(i.number)}</a>${qaTag(pr.repo,i.number)}`).join(' ');
 const mine=next.owner==='You',round=cols?.html||'';
 return `<div class="pr-row ${cols?'motion-row':''} ${chosen?'selected':''}" role="listitem">
  <label class="row-check"><input type="checkbox" data-change="selectPR" value="${esc(pr.id)}" ${chosen?'checked':''} aria-label="Select PR #${pr.number}"></label>
  <div class="pr-main">
   <a class="pr-title" href="${esc(pr.url)}" target="_blank" rel="noopener noreferrer">${esc(pr.title)}</a>
   <div class="pr-meta"><span>#${pr.number}</span>${pr.isDraft?'<span class="tag tone-muted">Draft</span>':''}${issues?`<span>${issues}</span>`:''}${epicTag(pr.epic)}<span>updated ${relative(pr.updatedAt||pr.observedAt)}</span>${pr.state!=='OPEN'?'':cols?readinessLink(pr):readinessChip(pr)}${pr.watch&&pr.state==='OPEN'?`<span class="tag tone-sapphire" title="Another agent owns this PR. Warp Speed shows its checks and never acts on it.">${icon('eye')}Watching</span>`:''}${!pr.watch&&prStall(pr)?`<span class="tag tone-amber" title="${esc(prStall(pr)+' Open it and choose Decide for me.')}">Stalled</span>`:''}${pr.error?`<span class="error-text">${esc(pr.error)}</span>`:''}</div>
   ${pr.state==='OPEN'?prPulse(pr):''}
  </div>
  ${round||`<div class="pr-signals">${pr.state==='OPEN'&&CI_STATUS.has(st.label)?'':badge(st.label,st.tone)}${pr.state==='OPEN'?ciBadge(pr):''}</div>
  <div class="pr-next ${mine?'mine':''} ${next.running?'running':''}" title="${esc(next.detail)}"><small>${nextLabel(next)}</small><span>${esc(next.label)}</span>${next.asked?.length?`<em class="pr-next-who">from ${esc(nameList(next.asked.map(l=>'@'+l)))}</em>`:''}${pr.state==='OPEN'?nextActs(pr,next):''}</div>
  <div class="pr-progress">${pr.state==='OPEN'&&pr.watch?watchProgress(pr):prRowProgress(pr)}</div>`}
  <button class="icon-button" data-do="prDetail" data-id="${esc(pr.id)}" aria-label="Details for PR #${pr.number}" title="Checks, reviews and history">${icon('right')}</button>
 </div>${pr.state==='OPEN'&&ui.readyOpen.has(pr.id)?`<div class="pr-ready-inline" role="listitem">${readinessPanel(pr,readinessCache.get(pr.id))}${prHarness(pr)}</div>`:''}`;
}
const SHOT_BUTTON=`<button type="button" class="button ghost small" data-do="tableShot" data-shot-hide title="Copy a picture of this table">${icon('camera')}Screenshot</button>`;
function readinessChip(pr){
 const open=ui.readyOpen.has(pr.id),r=pr.readiness?.head===pr.headRefOid?pr.readiness:null;
 const asked=r?.state==='handoff'?requestedReviewers(pr):[];
 const label=asked.length?'Review requested':r?.label,detail=asked.length?`Every gate Warp Speed read passed on this head. Waiting on ${asked.join(', ')}.`:r?.detail;
 return `<button type="button" class="tag tone-${r?.tone||READY_TONE[r?.state]||'muted'} ready-chip" data-do="toggleReadiness" data-id="${esc(pr.id)}" aria-expanded="${open}" title="${esc(detail||'Show the readiness table for this head')}">${icon(open?'down':'right')}${esc(label||'Readiness')}</button>`;
}
// Beside a round box the round is the status, so the readiness matrix is only linked, not judged again.
function readinessLink(pr){
 const open=ui.readyOpen.has(pr.id);
 return `<button type="button" class="link-button" data-do="toggleReadiness" data-id="${esc(pr.id)}" aria-expanded="${open}" title="Readiness matrix for this head">${icon('layers')}Readiness</button>`;
}
// Which checks are still running or failed on the head, each linked to its GitHub run.
function watchProgress(pr){
 const w=watchReport(pr),[xs,tone]=w.failing.length?[w.failing,'red']:[w.running,'purple'];
 const line=xs.length?xs.slice(0,2).map(c=>`<span>${gemDot(tone)}<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer" title="${esc(c.name)}">${esc(c.name)}</a></span>`).join('')+(xs.length>2?`<em>and ${xs.length-2} more</em>`:''):`<span>${gemDot(w.tone)}${esc(w.label)}</span>`;
 return `<small class="pr-progress-k">${w.failing.length?'Failing':w.running.length?'Running':'Checks'}</small><span class="watch-checks">${line}</span><small>checked ${relative(pr.observedAt)}</small>`;
}
function prRowProgress(pr){
 const run=runsForPR(pr).find(r=>!r.issueTask&&!r.reviewTask);
 if(!run){const from=launchedFrom(pr),launch=from&&state.runs.find(r=>r.issueTask==='implement'&&r.issueUrls?.includes(from.url));
  if(!launch)return '<span class="muted">No runs yet</span>';
  const [label,tone]=launch.status==='running'?['Running','purple']:runState(launch);
  return `<small class="pr-progress-k">Last run</small><button class="link-button" data-do="tab" data-value="issues" title="Opened by the launch of issue #${from.number}; its journey is in the Research tab">${gemDot(tone)}Launch #${esc(from.number)}</button><small>${esc(label)} · ${relative(launch.finishedAt||launch.startedAt)}</small>`;}
 if(run.status==='running')return `<button class="link-button" data-do="prDetail" data-id="${esc(pr.id)}">${icon('activity')}Watch live log</button>${statusPin(run,{compact:true})}${doneCard(run,{compact:true})}`;
 const [label,tone]=runState(run);
 return `<small class="pr-progress-k">Last run</small><button class="link-button" data-do="prDetail" data-id="${esc(pr.id)}" title="Open the previous run's log">${gemDot(tone)}${esc(ACTIONS[runAction(run)]?.label||run.action)}</button><small>${esc(label)} · ${relative(run.finishedAt||run.startedAt)}</small>`;
}
function actionAvailability(action,selected,p){
 const open=selected.filter(pr=>pr.state==='OPEN'),closed=selected.length-open.length;
 if(!selected.length)return 'Select pull requests first.';
 if(p.contributionPaused&&!['status','explain'].includes(action))return 'Contributions are paused for this project.';
 const watched=open.filter(pr=>pr.watch);
 if(watched.length&&!['status','explain'].includes(action))return `${watched.map(pr=>'#'+pr.number).join(', ')} ${watched.length>1?'are':'is'} watched: another agent owns ${watched.length>1?'them':'it'}. Stop watching to run ${ACTIONS[action]?.label||action} on ${watched.length>1?'them':'it'}.`;
 if(['repair','goal','autopilot','chain'].includes(action)&&closed)return `${ACTIONS[action].label} works on open PRs only.`;
 if(action==='testing'){if(closed)return 'Test works on open PRs only.';const left=open.filter(pr=>!evidenceRun(pr)),free=maxAgents()-activeRuns().length;
  if(!left.length)return open.length>1?'These PRs are already being tested.':'This PR is already being tested.';
  if(left.length>free)return free>0?`Warp Speed runs ${maxAgents()} agents at once. Select ${free===1?'one PR':`up to ${free} PRs`} to test.`:`All ${maxAgents()} agents are busy.`;}
 if(['autopilot','evidence'].includes(action)&&selected.length!==1)return 'Select exactly one PR.';
 if(action==='evidence'&&closed)return 'Gather evidence works on open PRs only.';
 if(action==='repair'){const free=maxAgents()-activeRuns().length;if(selected.length>free)return free>0?`Warp Speed runs ${maxAgents()} agents at once, one Repair per PR. Select ${free===1?'one PR':`up to ${free} PRs`}.`:'';}
 if(action==='chain'&&selected.length<2)return 'Select at least two dependent PRs.';
 return '';
}
function actionDock(p,selected){
 if(!selected.length)return '';
 const ids=selected.map(pr=>pr.id);
 if(isBusy(undefined,ids)){const r=busyRun(undefined,ids),pr=r&&state.prs.find(x=>x.id===(r.prId||r.prIds?.[0]));
  return `<div class="action-dock busy" role="status" title="${esc(busyText(undefined,ids))}"><span class="spinner tiny" aria-hidden="true"></span><strong>${esc(busyShort(undefined,ids))}</strong>${pr?`<button class="link-button" data-do="prDetail" data-id="${esc(pr.id)}">${icon('activity')}Watch live log</button>`:''}<button class="link-button" data-do="clearSelection">Clear</button></div>`;}
 return `<div class="action-dock" role="toolbar" aria-label="Actions for selected pull requests">
  <div class="dock-count"><strong>${selected.length}</strong><span>selected</span><button class="link-button" data-do="clearSelection">Clear</button></div>
  <div class="dock-actions">${PR_ACTIONS.map(a=>{const why=actionAvailability(a,selected,p);return `<button class="dock-action ${a==='repair'?'primary':''}" data-do="openAction" data-action="${a}" ${why?'disabled':''} title="${esc(why||ACTIONS[a].desc)}">${icon(ACTIONS[a].icon)}<span>${DOCK_LABEL[a]||ACTIONS[a].label}</span></button>`;}).join('')}</div>
 </div>`;
}
/* Repair's default direction: the race to ready for review in as few rounds as possible, naming the stations that apply to
   the selected PRs and the ones failing now, with where to read each failing station's evidence. */
const REPAIR_STATIONS=['CI','Images','E2E','CodeRabbit','Human review','Review threads','PR Advisor','Signed commits','Merge conflicts'];
const REPAIR_EVIDENCE={CI:'read the logs of each failed job.',Images:'read the logs of each failed job.',E2E:'read the logs of each failed job, starting with the planner: a run that failed before it checked out the PR tested no PR code.',CodeRabbit:'read every open CodeRabbit thread.','Human review':'read the latest review from each person who requested changes, and every thread in it.','Review threads':'read every open thread from people or other bots.','PR Advisor':"read each failed reviewer's findings.",'Signed commits':'find each unsigned commit.','Merge conflicts':'merge the base branch and resolve each conflict.'};
const REPAIR_RULES={E2E:'E2E: before changing code for a failed job, compare it with the latest E2E run on the base branch. A job that fails there too, or tests nothing this PR changes, is not this PR\'s failure: report it and change nothing for it. When a run failed on its own inputs, such as a selector the planner rejects, dispatch it again with valid inputs and change no code for it.',CodeRabbit:'CodeRabbit: fix each finding that is valid in this push. Challenge a finding only when you have evidence it is wrong: reply on its thread with that evidence and push nothing for it. If CodeRabbit does not accept the challenge, fix it in the next push, reply with the commit, and resolve the thread.','Human review':'Human review: address every change each reviewer asked for in this push. Reply on each of their threads with the commit that addresses it, or with your evidence when you disagree, and leave resolving the thread to the reviewer. When the pushes since their review already address every point, push nothing: post one short reply on the PR saying what changed for each point and the commit that changed it, in plain conversational sentences, then request their review again with gh pr edit --add-reviewer.','Review threads':'Review threads: fix each valid finding in this push. If one is not valid, reply on the thread with the reason. Then resolve a bot\'s thread yourself, and leave a person\'s thread for them to resolve.','PR Advisor':'PR Advisor: it reads no PR comments, so do not answer it on the PR. Fix what each finding needs in this push, or report why one does not apply to this change. When it reports no code findings and waits only on E2E coverage, change nothing for it: it can turn green when it judges the head again after that E2E passes, unless it asks for coverage no E2E selector provides.'};
function repairStation(row){
 const id=row.id||'';
 if(id==='checks:images')return 'Images';
 if(id==='checks:e2e'||id==='dispatch')return 'E2E';
 if(id.startsWith('checks:'))return 'CI';
 if(id==='coderabbit')return 'CodeRabbit';
 if(id==='findings')return 'Review threads';
 if(id==='human')return 'Human review';
 if(id.startsWith('gate:'))return 'PR Advisor';
 if(id==='signatures')return 'Signed commits';
 if(id==='merge')return 'Merge conflicts';
 return null;
}
/* Repair's direction: what failed on the latest head first, then one section per failing station listing each of its
   failures (every failed check, E2E run and CodeRabbit thread), so the agent fixes all of them in one batch. */
function repairDirection(prs){
 /* Commands take at most 4000 characters of direction; long evidence is clipped, then the longest lists are cut, until it fits. */
 const DIRECTION_MAX=3900;
 const fits=[{item:Infinity,quote:Infinity,lines:Infinity},{item:420,quote:220,lines:8},{item:280,quote:150,lines:5},{item:180,quote:90,lines:3},{item:120,quote:60,lines:2}];
 let text='';
 for(const fit of fits){text=repairDirectionFit(prs,fit);if(text.length<=DIRECTION_MAX)return text;}
 return text.slice(0,DIRECTION_MAX-1)+'…';
}
function repairDirectionFit(prs,fit){
 const clip=(t,n)=>t.length>n?`${t.slice(0,n-1).trimEnd()}…`:t;
 const applies=new Set(),failing=new Set(),now=new Map(),items=new Map(),lastRound=[],heads=[];let unreviewed=false,advisorGap=false;
 const tag=pr=>prs.length>1?`#${pr.number}: `:'',add=(m,k,v)=>m.set(k,[...(m.get(k)||[]),v]);
 for(const pr of prs){
  if(pr.headRefOid)heads.push(`${tag(pr)}${pr.headRefOid.slice(0,7)}`);
  for(const row of readyRows(pr)){const st=repairStation(row);if(!st||row.state==='skipped'||st==='Human review'&&row.state!=='failed')continue;applies.add(st);
   if(row.state==='failed'||st==='CodeRabbit'&&row.state==='stale'){failing.add(st);if(st==='CodeRabbit'&&row.state==='stale')unreviewed=true;
    if(row.reason)add(now,st,`${tag(pr)}${String(row.reason).trim()}`);}}
  if(pr.readinessFacts?.threadsRequired)applies.add('Review threads');
  const each=repairItems(pr);
  for(const [st,xs] of Object.entries(each))if(failing.has(st))for(const x of xs)add(items,st,`${tag(pr)}${clip(x,fit.item)}`);
  const threads=pr.readinessFacts?.threads;
  if(failing.has('Review threads')&&threads?.url&&now.get('Review threads'))now.set('Review threads',now.get('Review threads').map(l=>`${l.replace(/\.$/,'')}, on the Files tab: ${threads.url}`));
  const rj=rejectedDispatch(pr);
  if(rj&&failing.has('E2E')){items.delete('E2E');now.set('E2E',[`${tag(pr)}The latest E2E failed at "${rj.step}" before checking out the PR, because its planner rejected ${rj.inputs}. No PR code ran, so there is nothing to fix in code and a rerun repeats the same inputs. Dispatch a new E2E for this head with empty selectors, the repository's default selection, or ones its E2E procedure supports. A new dispatch with corrected inputs is not a repeat of the failed run.`]);}
  const gap=advisorUncovered(pr);
  if(gap.length&&failing.has('PR Advisor')){advisorGap=true;now.set('PR Advisor',[`${tag(pr)}No code findings. Its specialists ask for E2E coverage that no E2E selector provides, in ${gap.length} ${gap.length===1?'area':'areas'}: ${gap.map(g=>`${g.area}: "${clip(g.text,fit.quote)}"`).join(' ')} A passing E2E does not clear these. Add a test or PR evidence only where this PR can give what one asks for; otherwise change nothing for them and report each one, quoted, as needing a reviewer's decision.`]);}
  /* A rejected E2E dispatch explains the last verdict on this head itself, and a verdict that the head was green is
     contradicted by the failures read since; neither is carried as a lead. */
  const last=rj?null:state.runs.filter(r=>r.goal?.end?.reason&&r.goal.end.head===pr.headRefOid&&runCoversPR(r,pr)).sort((a,b)=>String(b.finishedAt||'').localeCompare(String(a.finishedAt||'')))[0],end=last?.goal.end;
  // E2E dispatched after that round ended is newer evidence than its verdict.
  const newer=(pr.evidence&&pr.evidence.head===pr.headRefOid?pr.evidence.dispatched||[]:[]).some(w=>(Date.parse(w.status==='completed'?w.updatedAt||w.startedAt:w.startedAt)||0)>(Date.parse(last?.finishedAt)||Infinity));
  if(end&&!newer&&!(failing.size&&['rfr','ready','pass','passed'].includes(end.kind)))lastRound.push(`${tag(pr)}${clip(String(end.reason).trim(),fit.item)}`);
 }
 const order=xs=>REPAIR_STATIONS.filter(x=>xs.has(x)),all=order(applies),bad=order(failing),green=all.filter(x=>!failing.has(x));
 if(!all.length)return '';
 const list=xs=>xs.length>1?`${xs.slice(0,-1).join(', ')} and ${xs.at(-1)}`:xs[0];
 const count=x=>{const n=items.get(x)?.length||0;return n>1?`${n} failures`:'';};
 const head=heads.length?`Latest head ${heads.join(', ')}`:'The latest head';
 const opening=bad.length?`${head} fails at ${bad.length} ${bad.length===1?'station':'stations'}: ${list(bad.map(x=>count(x)?`${x} (${count(x)})`:x))}.${green.length?` Green: ${list(green)}.`:''}`:`${head}: every station is green.`;
 const section=x=>{
  const lines=items.get(x)?.length&&!(x==='E2E'&&now.get('E2E')?.[0]?.includes('planner rejected'))?items.get(x):now.get(x)||[];
  const evidence=x==='CodeRabbit'&&unreviewed?'It has not reviewed the latest head, so post one comment that says only @coderabbitai review, then read every thread it opens.':`Evidence: ${REPAIR_EVIDENCE[x]}`;
  const shown=lines.length>fit.lines?[...lines.slice(0,fit.lines),`and ${lines.length-fit.lines} more of the same kind: read each one's evidence too.`]:lines;
  const rule=x==='PR Advisor'&&advisorGap?'it reads no PR comments, so do not answer it on the PR.':REPAIR_RULES[x]?.replace(/^[\w ]+: /,'');
  return [`## ${x}${count(x)?`: ${count(x)}`:''}`,evidence,...shown.map(l=>`- ${l}`),...(rule?[`Rule: ${rule}`]:[])].join('\n');
 };
 return `Goal: every station green and the PR ready for human review, in as few repair rounds as possible.

${opening}
${lastRound.length?`The last round on this head concluded: ${lastRound.join(' ')} Check that against the evidence before you act on it.\n`:''}
Repair every failure below in one batch. Read the evidence of all of them first and find the root cause of each, then fix them together in one commit and one push. Do not push a fix for one station while another is still unexplained.${failing.has('Merge conflicts')?' Resolve the merge conflicts first, so you reproduce and fix the other failures on the merged code.':''}
${bad.length?`\n${bad.map(section).join('\n\n')}\n`:''}
## Before you push
Run the same tests and linters those stations run, and make sure they pass locally. Keep each fix to what its station needs, so it does not cause new failures in the next round. If a station fails for a reason this PR cannot fix, say which station and why, and change nothing for it.

Stop when every station is green on the latest head.`;
}
function actionDialog(action,prefs={}){
 const p=project();if(!p)return;
 const all=projectPRs(p),selected=ui.selectedPRs.map(id=>all.find(pr=>pr.id===id)).filter(Boolean);
 const meta=ACTIONS[action],writes=!meta.readOnly,chain=action==='chain',canLand=['autopilot','chain'].includes(action);
 const why=actionAvailability(action,selected,p);
 const defaultOn=['repair','goal','autopilot','evidence'].includes(action);
 prefs={...prefs,publish:prefs.publish??defaultOn,fullAccess:prefs.fullAccess??defaultOn};
 openModal(`<form id="action-form" data-action="${action}" class="dialog-form">
  <header class="dialog-head"><span class="dialog-icon">${icon(meta.icon)}</span><div><h2 id="dialog-title">${meta.label}</h2><p>${esc(meta.desc)}</p></div></header>
  <div class="dialog-cols"><div class="dialog-col">
  <section class="dialog-section"><h3>${chain?'Order · parent first':plural(selected.length,'pull request')}</h3>
   <ol class="picked-list ${chain?'ordered':''}">${selected.map((pr,i)=>`<li><span class="num">#${pr.number}</span><span class="title" title="${esc(pr.title)}">${esc(pr.title)}</span>${chain?`<span class="order-buttons"><button type="button" class="icon-button small" data-do="chainMove" data-id="${esc(pr.id)}" data-dir="-1" ${i===0?'disabled':''} aria-label="Move #${pr.number} earlier">${icon('up')}</button><button type="button" class="icon-button small" data-do="chainMove" data-id="${esc(pr.id)}" data-dir="1" ${i===selected.length-1?'disabled':''} aria-label="Move #${pr.number} later">${icon('down')}</button></span>`:''}</li>`).join('')}</ol>
   ${chain?'<p class="hint">The agent verifies real branch dependencies before editing.</p>':''}
   ${action==='repair'&&selected.length>1?`<p class="hint">${selected.length} agents in parallel, one per PR.</p>`:''}
  </section>
  ${writes&&['repair','goal','autopilot','chain','evidence'].includes(action)?`<section class="dialog-section"><label class="field-label" for="action-direction">Direction for the agent <small>optional</small></label><textarea class="field direction-box" id="action-direction" name="direction" rows="12" maxlength="4000" placeholder="For example: port the fix to the initial prompt only and drop the edits to the removed reply flow.">${esc(prefs.direction||(action==='repair'?repairDirection(selected):''))}</textarea></section>`:''}
  </div><div class="dialog-col">
  ${writes?`<section class="dialog-section"><h3>Permissions</h3>
   ${action==='evidence'?switchRow('publish',prefs.publish,'Post the evidence and start workflows','On: one evidence comment is posted on the PR as you, and if you maintain the repository, the workflows that cover other platforms are started at the PR head. Off: the comment and workflow commands are written in the report for you.')
    :['repair','goal'].includes(action)&&selected.length?`<p class="hint">${icon('check')}Pushes each fix${p.draftExitOptIn?' and leaves draft when all stations are green':''}.</p>`
    :switchRow('publish',prefs.publish,'Push verified repairs to your PR branches',`On: commits are pushed and PR descriptions updated. Drafts stay drafts. Off: everything stays local.`)}
   ${canLand?switchRow('merge',prefs.publish&&prefs.merge,'Land after every gate passes','Needs push permission. Required reviews and branch rules still apply.',!prefs.publish):''}
   ${switchRow('fullAccess',prefs.fullAccess,'Run with full access','For tests that need other processes, ports or files outside the checkout.')}
   ${prefs.sandboxNote?`<p class="hint">${icon('shield')}${esc(prefs.sandboxNote)}</p>`:''}
  </section>
  <details class="advanced" ${prefs.workspace?'open':''}><summary>Advanced</summary><label class="field-label" for="action-workspace">Local checkout override</label><input class="field" id="action-workspace" name="workspace" value="${esc(prefs.workspace||'')}" placeholder="Automatic: Warp Speed finds or prepares a checkout"></details>`:`<p class="safe-note">${icon('shield')}Read-only. Nothing in the repository or on GitHub changes.</p>`}
  </div></div>
  ${agentLine()}
  <p class="error-text" role="alert" data-form-error>${esc(why)}</p>
  <footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit" ${why||isBusy(undefined,selected.map(pr=>pr.id))?'disabled':''}>${icon('play')}${isBusy(undefined,selected.map(pr=>pr.id))?'Agent busy on this work':`Run ${meta.label}`}</button></footer>
 </form>`,{kind:'wide',label:'dialog-title'});
}
function agentLine(){return `<p class="agent-line">${icon(selectedAgent()==='cursor'?'terminal':'sparkles')}<span>Runs with <strong>${esc(agentSummary())}</strong></span><button type="button" class="link-button" data-do="agentSettings">Change</button></p>`;}
// One choice for a launch: stop with a brief to read, or carry the issue through to a PR that is ready for review.
const KEEP_GOING='Warp Speed implements the issue, pushes it and opens the PR, then carries it through CI and reviews and pauses when it is ready for review.';
function pauseRow(research,{fixed=''}={}){
 const card=(value,title,detail,on,off)=>`<label class="setup-choice ${off?'is-disabled':''}"><input type="radio" name="pause" value="${value}" ${on?'checked':''} ${off?'disabled':''}><span><strong>${title}</strong><small>${detail}</small></span></label>`;
 return `<fieldset class="pause-choices"><legend class="field-label">When should Warp Speed pause?</legend>${card('research','After research','The agent explains the issue and writes a checklist without changing anything, then waits for you to move forward.',research||fixed,false)}${card('rfr','At ready for review',fixed||KEEP_GOING,!research&&!fixed,Boolean(fixed))}</fieldset>`;
}
const keepGoing=()=>`<p class="hint">${KEEP_GOING}</p>`;
const pausesAfterResearch=form=>form.elements.pause?.value==='research';
function switchRow(name,checked,title,detail,disabled=false){
 return `<label class="switch-row ${disabled?'is-disabled':''}"><input type="checkbox" name="${name}" role="switch" ${checked?'checked':''} ${disabled?'disabled':''}><span class="switch" aria-hidden="true"></span><span><strong>${title}</strong><small>${detail}</small></span></label>`;
}

/* Run card: shared by Workspace and Activity */
function runExplanation(run){
 const block=runBlock(run);
 if(block)return `${block.access?'Blocked by a GitHub access error':'Blocked'}. Nothing was pushed.${block.reason?' '+block.reason:''}`;
 if(run.status==='running')return run.phase||'Preparing project guidance and checkout…';
 if(run.status==='failed')return run.agentStartedAt||run.prId?'The agent stopped with an error. Read the details before retrying.':`${AGENT_NAMES[run.agent]||'The agent'} did not start. No work was done by this run.`;
 if(run.status==='completed')return runAction(run)==='explain'?'Explanation ready below.':`${AGENT_NAMES[run.agent]||'Codex'} finished. The report covers changes, tests and anything still blocked. It does not mean anything merged.`;
 if(run.status==='interrupted')return 'The local service stopped while this run was active.';
 return 'Stopped before completion.';
}
function runSummary(run){
 if(run.projectResult?.summary)return run.projectResult.summary;
 if(run.error)return run.error;
 if(run.issueShortlist)return issueRunResult(run);
 return runExplanation(run);
}
const STAGE_STATUS={prepare:'Getting ready',review:'Reviewing the change',repair:'Repairing',checks:'Checking CI and reviews',delivery:'Checking delivery gates',research:'Researching',implement:'Implementing'};
function runLogEntries(run){return run.progress?.length?run.progress:run.output?[{text:run.output,at:run.lastActivityAt||run.startedAt}]:[];}
function runLiveLine(run){
 const entries=run.progress||[],stage=entries.at(-1)?.stage;
 const note=[...entries].reverse().find(e=>e.stage!=='result'&&!isCommandEntry(run,e));
 const line=stripStage(note?.text||'').split('\n').find(l=>l.trim())||'';
 return `<p class="run-live-line" role="status"><span class="spinner tiny" aria-hidden="true"></span><span><strong>${esc(STAGE_STATUS[stage]||run.phase||'Working')}</strong>${line?` <span>${inline(line.length>180?line.slice(0,177)+'...':line)}</span>`:''}</span>${contextButton(run)}</p>${statusPin(run,{compact:true})}`;
}
const hasContext=run=>Boolean(run?.threadId&&run.agent!=='cursor');
const contextButton=(run,cls='button ghost small')=>hasContext(run)?`<button type="button" class="${cls}" data-do="runContext" data-run="${esc(run.id)}" title="What filled the agent's context window during this run${run.status==='running'?', updating while it runs':''}">${icon('layers')}<span>Context</span></button>`:'';
/* Contradictions between the review's evidence and what is about to be posted, such as approving over an open finding.
   Posting needs a tick to confirm they were read; the server checks the same list and rereads CI before it posts. */
function reviewClash(x,event,body){
 const list=contradictions(x,{event,comment:body}).filter(c=>c.blocks.includes(event)),left=rjCoverage(x,body).filter(c=>!c.covered).length;
 if(!list.length&&!left)return '';
 return `<div class="review-missed review-clash"><p><strong>Check before posting.</strong>${list.length?' The review\'s own evidence disagrees with this:':''}</p>${list.length?`<ul>${list.map(c=>`<li>${esc(c.text)}</li>`).join('')}</ul>`:''}${left?`<p>${plural(left,'item')} listed above ${left===1?'is':'are'} not in the comment, so the author's agent will not see ${left===1?'it':'them'}.</p>`:''}<label class="check-row"><input type="checkbox" name="acknowledged"> I read these and still want to post</label></div>`;
}
// The draft to post: the agent's comment plus anything unverified it left out. Older reviews get it here too.
const reviewDraft=x=>x.posted?x.comment:withNotVerified(plainDashes(x.comment),x).comment;
// Inline comments: shown under the draft, editable and removable when posting. Their text counts as part of the review.
const inlineWhere=c=>`${c.path}:${c.startLine?`${c.startLine}-`:''}${c.line}`;
function reviewInlinePreview(x){
 const list=x.inline||[];if(!list.length)return '';
 return `<div class="review-inline"><p class="review-inline-head">${x.posted?'Posted':'Inline'} comments (${list.length})${x.posted?'':', on the changed lines'}</p><ul>${list.map(c=>`<li><code>${esc(inlineWhere(c))}</code> ${esc(c.body)}${c.suggestion!=null?'<span class="muted"> · includes a suggested change</span>':''}</li>`).join('')}</ul></div>`;
}
function reviewInlineFields(x){
 const list=x.inline||[];if(!list.length)return '';
 return `<fieldset class="review-inline-edit"><legend>Inline comments (${list.length})</legend><p class="muted">Each goes on its line in the PR. One that is not on a changed line is added to the comment as file:line text instead.</p>${list.map((c,i)=>`<div class="inline-item"><label class="check-row"><input type="checkbox" name="inline-on-${i}" checked> <code>${esc(inlineWhere(c))}</code>${c.suggestion!=null?' <span class="muted">with a suggested change</span>':''}</label><textarea class="field" name="inline-${i}" rows="2" maxlength="2000" aria-label="Inline comment on ${esc(inlineWhere(c))}">${esc(c.body)}</textarea></div>`).join('')}</fieldset>`;
}
function inlineEdits(form,x){
 return (x.inline||[]).map((c,i)=>({index:i,include:Boolean(form.querySelector(`[name="inline-on-${i}"]`)?.checked),body:String(form.querySelector(`[name="inline-${i}"]`)?.value??c.body)}));
}
const reviewAllText=(body,x,edits)=>[body,...(x.inline||[]).map((c,i)=>{const e=edits?.[i];return e&&!e.include?'':`${c.path}:${c.line} ${e?.body??c.body}`;})].filter(Boolean).join('\n\n');
function reviewMissed(x,body){
 const missed=rjCoverage(x,body).filter(c=>!c.covered);if(!missed.length)return '';
 return `<div class="review-missed"><p><strong>Not in the comment yet (${missed.length}).</strong> The review raised these earlier; add any the author can act on.</p><ul>${missed.map(c=>`<li><b>${esc(c.station)}: ${esc(c.name)}</b>${c.detail?` ${esc(c.detail)}`:''}</li>`).join('')}</ul></div>`;
}
const runDownloads=run=>`<span class="run-downloads">${contextButton(run)}<a class="button ghost small" href="/api/runs/${encodeURIComponent(run.id)}/report.txt" download title="The agent report as a text file">${icon('download')}Report .txt</a><a class="button ghost small" href="/api/runs/${encodeURIComponent(run.id)}/log.txt" download title="Every message, command and output the agent produced, as a text file">${icon('download')}Full log .txt</a></span>`;
function runResult(run,report=runReport(run),scoped=false){
 if(run.status==='running')return runLiveLine(run);
 const explain=runAction(run)==='explain';
 if(report)return `<section class="run-result"><div class="run-result-head"><h4>${explain?'What this PR does':'Agent report'}</h4>${runDownloads(run)}</div><div class="markdown">${markdown(report.replace(/^\s*https:\/\/github\.com\/\S+\/pull\/\d+[ \t]*\n/,''))}</div></section>`;
 const missing=scoped&&runReport(run)?'The report does not mention this PR.':run.status==='completed'?`The agent finished without writing ${explain?'an explanation':'a report'}.`:`The agent stopped before writing ${explain?'an explanation':'a report'}.`;
 return `<p class="run-result-missing">${icon('alert')}${missing}</p>${runDownloads(run)}`;
}
/* A finished run's state keeps each command's first line; opening its output reads the full progress once. */
const fullProgress=new Map();
function loadFullProgress(id){
 if(fullProgress.has(id))return;
 fullProgress.set(id,null);
 api(`/api/runs/${encodeURIComponent(id)}/progress`).then(({progress})=>{fullProgress.set(id,progress||[]);render();refreshModal();},()=>fullProgress.delete(id));
}
function fullEntry(run,log){
 if(!log.slim)return log;
 return fullProgress.get(run.id)?.find(f=>f.at===log.at&&f.stage===log.stage&&f.kind===log.kind)||log;
}
const tightLog=text=>String(text||'').replace(/[ \t]+$/gm,'').replace(/\n{2,}/g,'\n').trim();
const clockTime=at=>new Date(at).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true});
function agentLogEntry(run,entry,key,{clock=true}={}){
 const log=fullEntry(run,entry),waiting=log.slim;
 const text=tightLog(log.text),lines=text.split('\n'),time=`<time datetime="${esc(log.at||'')}"${clock?` title="${esc(exactTime(log.at))}"`:''}>${esc(clock?clockTime(log.at):exactTime(log.at))}</time>`;
 if(!isCommandEntry(run,log)||!waiting&&lines.length<=6&&text.length<=600)return `<div class="log-entry">${time}<pre>${esc(text)}</pre></div>`;
 const head=lines[0].length>200?lines[0].slice(0,200)+'...':lines[0];
 const open=isOpen(key);if(open&&waiting)loadFullProgress(run.id);
 return `<div class="log-entry is-command">${time}<pre>${esc(head)}</pre><details class="log-more" data-key="${esc(key)}" ${waiting?`data-full-run="${esc(run.id)}"`:''} ${open?'open':''}><summary>Show full output${waiting?'':` (${lines.length} ${lines.length===1?'line':'lines'})`}</summary><pre>${waiting?'Loading the full output…':esc(text)}</pre></details></div>`;
}
function agentLog(run,entries,key,openByDefault=false){
 const shown=entries.filter(e=>e.text).slice(-40);
 return `<details class="agent-log" data-key="${esc(key)}" ${isOpen(key,openByDefault)?'open':''}><summary><span class="when-closed">Show agent log</span><span class="when-open">Hide agent log</span></summary>${agentHeader(run)}${shown.length?`${entries.length>shown.length?`<p class="hint">Showing the last ${shown.length} of ${entries.length} entries.</p>`:''}${shown.map((log,i)=>agentLogEntry(run,log,`${key}-${log.at||''}-${i}`)).join('')}`:'<p class="hint">No agent activity was recorded.</p>'}</details>`;
}
function journeyStrip(run,{logs:withLogs=true}={}){
 if(!run||run.issueTask||!['autopilot','goal','repair','chain'].includes(run.action))return '';
 const steps=journeySteps(run),active=steps.find(s=>['active','finished','failed','stopped'].includes(s.state));
 const chosen=steps.find(s=>s.id===journeySelection.get(run.id))||active||steps[0];
 const names={active:'In progress',visited:'Done',waiting:'Not reached',finished:'Finished',failed:'Failed',stopped:'Stopped',blocked:'Needs someone else'};
 const band=goalBand(run);
 const icons={prepare:'terminal',review:'eye',repair:'wrench',checks:'check',delivery:'rocket',result:'gem'};
 const legacy=!run.progress?.length;
 const logs=chosen.logs.length?chosen.logs:legacy&&chosen.id===active?.id?[{text:run.error||run.output||'Waiting for agent activity.',at:run.lastActivityAt||run.startedAt}]:[];
 return `<div class="journey ${band?'is-loop':''}" aria-label="Run stages" style="--steps:${steps.length}">${band?`<div class="journey-loop-back ${band.waiting?'is-waiting':''}" title="Review, repair and checks repeat in the same agent conversation until the PR is ready for review"><span>${icon('cycle')}${esc(band.text)}${band.waiting?` · ${esc(band.waiting)}`:''}</span></div>`:''}${steps.map(s=>`<button type="button" class="journey-step is-${s.state} ${s.id===chosen.id?'chosen':''}" data-do="journeyStage" data-run="${esc(run.id)}" data-stage="${s.id}" aria-pressed="${s.id===chosen.id}"><span class="journey-node">${icon(icons[s.id])}</span><strong>${s.label}</strong><small>${esc(s.note||names[s.state])}</small></button>`).join('')}</div>${withLogs?`
 <div class="journey-logs"><div class="row-between"><strong>Log</strong>${journeySelection.has(run.id)?`<button class="link-button" data-do="journeyFollow" data-run="${esc(run.id)}">Follow live progress</button>`:'<small class="muted">Following live progress</small>'}</div>${logs.length?logs.slice(-8).map(log=>`<div class="log-entry"><time datetime="${esc(log.at||'')}" title="${esc(exactTime(log.at))}">${esc(clockTime(log.at))}</time><pre>${esc(tightLog(log.text))}</pre></div>`).join(''):'<p class="hint">No activity recorded for this stage yet.</p>'}</div>`:''}`;
}
/* One agent's whole log as a terminal; picking a stage in the diagram narrows it to that stage. */
/* The coding agent a run used, at the top of its log. Runs from before Warp Speed recorded it show what they saved. */
function agentHeader(run){
 const i=run.agentInfo||(run.agent?{name:AGENT_NAMES[run.agent]||run.agent,model:run.model}:null);if(!i)return '';
 const model=run.agentModel||(i.model&&modelLabel(i.model))||(i.agent==='cursor'?'Cursor\'s default':'');
 const rows=[['Agent',[i.name,i.version].filter(Boolean).join(' · ')],['Signed in',i.signIn],['Model',[model,i.effort&&`${i.effort} reasoning`].filter(Boolean).join(' · ')],['Spent',run.spendMeter?'':run.spendText],['Access',i.access||(run.readOnly?'Read only':run.permissions?run.permissions.fullAccess?'Full access was asked for':'Sandboxed: edits in the run\'s folders':'')]].filter(([,v])=>v);
 return `<dl class="agent-header">${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
}
/* What the run has spent as a dial against its limit, the cost of each turn as bars, and the project's day as a bar.
   A run without a limit shows the dial empty, so the amount still reads at a glance. */
const usdText=n=>n==null?'–':n<100?`$${n.toFixed(2)}`:`$${Math.round(n)}`;
const tokText=n=>n>=1e6?`${(n/1e6).toFixed(1)}M`:n>=1e3?`${Math.round(n/1e3)}k`:String(n);
function spendShare(used,limit){const f=[limit?.usd&&used.usd!=null?used.usd/limit.usd:0,limit?.tokens?used.tokens/limit.tokens:0];return Math.max(...f);}
const spendTone=f=>f>=0.85?'ruby':f>=0.6?'topaz':'emerald';
// The run's spend as one chip: what it used against its limit, coloured as it nears it.
function spendChip(run){
 const m=run.spendMeter;if(!m)return '';
 const f=m.limit?Math.min(1,spendShare(m,m.limit)):0,stopped=run.goal?.end?.kind==='spend';
 return `<span class="spend-chip tone-${stopped?'ruby':m.limit?spendTone(f):'sapphire'}" title="${esc(`${tokText(m.tokens)} tokens over ${plural(m.turns,'turn')}`)}">${usdText(m.usd)}${m.limit?.usd?` of ${usdText(m.limit.usd)}`:''}${stopped?' · stopped':''}</span>`;
}
// Under a running PR's title: the agent's next step, the run's spend and its definition of done, without opening it.
function prPulse(pr){
 const i=prInstruments(pr);
 const bits=`${i.status?statusPin(i.status,{compact:true}):''}${i.meter?spendChip(i.meter):''}${i.done?doneCard(i.done,{compact:true}):''}`;
 return bits?`<div class="pr-pulse">${bits}</div>`:'';
}
/* The runs each card reads: a running run alone, so nothing stale mixes in; with nothing running, the PR's latest spend
   and definition of done stay up, each from the last run that had one. The agent's Done and Next only describe a live
   run: once it ends, checks, review and the timeline move on without it. */
function prInstruments(pr,run=prRunning(pr)){
 const live=run?.status==='running',rs=live?[run]:runsForPR(pr).filter(r=>r.kind==='command'&&!sideRun(r)&&!r.issueTask);
 return {meter:rs.find(r=>r.spendMeter),status:live?rs.find(r=>r.agentStatus):undefined,done:rs.find(r=>r.goal?.done?.rubric?.length||r.goal?.grades?.length)};
}
// PR Journey: the run's spend and the agent's Done and Next under the journey's own status sentence.
// The definition of done sits on the Approval stop: it is what must pass before the PR goes to review.
function jlDoneBadge(pr,run){
 const r=prInstruments(pr,run).done,d=r?doneCard(r,{compact:true}):'';
 return d?`<span class="jl-dod" style="left:${stationX(JS.queue)};top:${JL_Y}px">${d}</span>`:'';
}
function jlInstruments(pr,run){
 const i=prInstruments(pr,run),cards=[i.meter&&spendGauge(i.meter),i.status&&statusPin(i.status)].filter(Boolean);
 return cards.length?`<div class="jl-instruments n-${cards.length}">${cards.join('')}</div>`:'';
}
function spendGauge(run){
 const m=run.spendMeter;if(!m)return '';
 const f=m.limit?Math.min(1,spendShare(m,m.limit)):0,tone=spendTone(f),r=26,arc=Math.PI*r,a=Math.PI*(1-f),nx=32+r*Math.cos(a),ny=32-r*Math.sin(a);
 const of=m.limit?[m.limit.usd&&`of ${usdText(m.limit.usd)}`,m.limit.tokens&&`${tokText(m.limit.tokens)} tokens`].filter(Boolean).join(' · '):'no limit';
 const dial=`<svg class="spend-dial tone-${tone}" width="64" height="40" viewBox="0 0 64 40" aria-hidden="true"><path class="spend-track" d="M6 32 A26 26 0 0 1 58 32" pathLength="${arc.toFixed(1)}"/>${m.limit?`<path class="spend-red" d="M6 32 A26 26 0 0 1 58 32" pathLength="100" stroke-dasharray="0 85 15 0"/>${[0,.25,.5,.75,1].map(t=>{const q=Math.PI*(1-t),c=Math.cos(q),s=Math.sin(q);return `<line class="spend-tick" x1="${(32+36*c/1.0*0.53).toFixed(1)}" y1="${(32-36*s*0.53).toFixed(1)}" x2="${(32+15.5*c).toFixed(1)}" y2="${(32-15.5*s).toFixed(1)}"/>`;}).join('')}`:''}${m.limit?`<path class="spend-fill" d="M6 32 A26 26 0 0 1 58 32" pathLength="${arc.toFixed(1)}" stroke-dasharray="${(arc*f).toFixed(1)} ${arc.toFixed(1)}"/><line class="spend-needle" x1="32" y1="32" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}"/><circle class="spend-hub" cx="32" cy="32" r="2.5"/>`:''}</svg>`;
 const turns=m.perTurn||[],top=Math.max(0.01,...turns),bars=turns.length>1?`<span class="spend-turns" title="Cost of each of the last ${turns.length} turns">${turns.map((u,i)=>`<i style="height:${Math.max(8,Math.round(100*u/top))}%" title="Turn ${m.turns-turns.length+i+1}: ${usdText(u)}"></i>`).join('')}</span>`:'';
 const d=m.day,df=d?Math.min(1,spendShare(d,d.limit)):0;
 const day=d?`<span class="spend-day tone-${spendTone(df)}" title="Everything run on this project since midnight"><small>Today ${usdText(d.usd)} of ${d.limit.usd?usdText(d.limit.usd):`${tokText(d.limit.tokens)} tokens`}</small><b><i style="width:${(100*df).toFixed(1)}%"></i></b></span>`:'';
 return `<div class="spend-gauge${run.spendStop?' is-stopped':''}" aria-label="Spent ${usdText(m.usd)}, ${of}">${dial}<span class="spend-read"><strong>${usdText(m.usd)}</strong><small>${esc(of)}${run.spendStop?' · stopped here':''}</small><small>${tokText(m.tokens)} tokens · ${plural(m.turns,'turn')}</small></span>${bars}${day}</div>`;
}
/* The agent's latest status as two notes, what it finished and what happens next, under the run's own step row. Rounds
   left are Warp Speed's count for the Goal, not the agent's estimate. */
function statusPin(run,{compact=false}={}){
 const s=run.agentStatus;if(!s)return '';
 // A paused agent's last note ages while Warp Speed polls GitHub; the wait it polls is the current word.
 if(compact&&run.goal?.state==='waiting'&&run.goal.waitingFor)return `<span class="metro-mini" title="${esc([s.done&&`Agent's last note: ${s.done}`,s.blocked&&`Blocked then: ${s.blocked}`].filter(Boolean).join('\n'))}"><small>${esc(`Waiting: ${run.goal.waitingFor}`)}</small></span>`;
 if(compact)return `<span class="metro-mini${s.blocked?' is-blocked':''}" title="${esc([s.done&&`Done: ${s.done}`,s.next&&`Next: ${s.next}`,s.blocked&&`Blocked: ${s.blocked}`].filter(Boolean).join('\n'))}"><small>${esc(s.blocked?`Blocked: ${s.blocked}`:s.next?`Next: ${s.next}`:`Done: ${s.done}`)}</small></span>`;
 const g=run.goal,n=g?.max&&g.round?Math.max(0,g.max-g.round):null;
 const left=n==null?'':`<span class="metro-rounds" title="Round ${g.round} of ${g.max}">${n?`${plural(n,'round')} left`:'last round'}</span>`;
 return `<div class="metro${s.blocked?' is-blocked':''}" role="status" aria-label="${esc(`${s.blocked?'Blocked':'Latest status'}. ${s.next?`Next: ${s.next}`:''}`)}"><header><strong>${s.blocked?'Blocked':`Latest from ${esc(AGENT_NAMES[run.agent]||'the agent')}`}</strong>${left}<small>${esc(run.status==='running'?`updated ${relative(s.at)}`:`last update ${relative(s.at)}`)}</small></header>
  <div class="metro-notes">${s.done?`<p class="metro-done"><b>Done</b>${esc(s.done)}</p>`:''}${s.blocked?`<p class="metro-block"><b>Blocked</b>${esc(s.blocked)}</p>`:s.next?`<p class="metro-next"><b>Next</b>${esc(s.next)}</p>`:''}</div></div>`;
}
/* The definition of done as a meter: a ring with one segment per criterion, the criteria as chips, and the tries used.
   The grader runs only when the agent says the PR is ready, so the marks change then, not every round. */
function doneRing(states,size,label){
 const n=states.length,r=size/2-3,c=2*Math.PI*r,seg=c/n,gap=n>1?Math.min(5,seg/3):0,h=size/2;
 return `<svg class="dod-ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${states.map((s,i)=>`<circle class="is-${s}" r="${r.toFixed(2)}" cx="${h}" cy="${h}" stroke-dasharray="${(seg-gap).toFixed(2)} ${(c-seg+gap).toFixed(2)}" stroke-dashoffset="${(-i*seg).toFixed(2)}"/>`).join('')}${label?`<text x="${h}" y="${h}">${label}</text>`:''}</svg>`;
}
function doneCard(run,{compact=false}={}){
 const d=run.goal?.done,grades=run.goal?.grades||[],last=grades.at(-1),rubric=d?.rubric||last?.criteria.map(c=>c.criterion)||[];
 if(!rubric.length)return '';
 const checking=Boolean(d?.grading),states=rubric.map((_,i)=>{const c=last?.criteria[i];return checking?'checking':!c?'wait':c.met?'met':'miss';});
 const met=states.filter(s=>s==='met').length,n=rubric.length,misses=grades.filter(g=>!g.met).length,tries=d?.tries||3,all=!checking&&last?.met;
 const word=checking?'checking now':!last?'not checked yet':all?'met':`${met} of ${n} met`;
 if(compact)return `<span class="dod-mini${all?' is-done':''}" title="Definition of done: ${esc(word)}">${doneRing(states,16,'')}<small>${checking?'checking':last?`${met}/${n} done`:`${n} to check`}</small></span>`;
 const chip=(text,i)=>{const c=last?.criteria[i],s=states[i];return `<li class="is-${s}" title="${esc(c&&!checking?`${c.met?'Met':'Not met'}: ${c.evidence}`:s==='checking'?'Checking now':'Not checked yet')}">${s==='met'?'✓':s==='miss'?'✗':''}<span>${esc(text)}</span></li>`;};
 const dots=Array.from({length:tries},(_,i)=>`<i class="${i<misses?'is-used':''}"></i>`).join('');
 const when=checking?'A separate read-only agent is checking the PR':last?`Checked ${esc(String(last.head||'').slice(0,7))} ${esc(relative(last.at))}`:'Checked when the agent says the PR is ready';
 return `<section class="dod${all?' is-done':''}${checking?' is-checking':''}" aria-label="Definition of done: ${esc(word)}">${doneRing(states,44,checking?'…':last?`${met}/${n}`:`${n}`)}
  <div class="dod-body"><header><strong>Definition of done</strong><span>${esc(word)}</span><small>${when}</small><span class="dod-tries" title="${plural(misses,'miss','misses')} of ${tries} allowed">${dots}<small>${misses?`${misses} of ${tries} tries used`:`${tries} tries`}</small></span></header>
  <ul class="dod-chips">${rubric.map(chip).join('')}</ul>${last&&!last.met&&last.fix&&!checking?`<p class="dod-next"><b>Next</b>${esc(last.fix)}</p>`:''}</div></section>`;
}
/* What proves the newest commit: Warp Speed's preflight, test rerun and local review, then the agent's reproduction
   and screenshots. Older commits of the run sit behind a picker. */
function evidenceCard(run){
 const all=Object.entries(run.evidence||{}).sort((a,b)=>Date.parse(b[1].at)-Date.parse(a[1].at));if(!all.length)return '';
 const pick=evidencePick.get(run.id),[commit,e]=all.find(([c])=>c===pick)||all[0];
 const row=(tone,label,text)=>`<li class="is-${tone}"><b>${tone==='pass'?'✓':tone==='fail'?'✗':'–'}</b><span>${esc(label)}</span><small>${esc(text)}</small></li>`;
 const p=e.preflight,t=e.tests,r=e.review,rows=[
  p&&row(p.failed.length?'fail':p.passed.length?'pass':'skip','Preflight',p.failed.length?`failed: ${p.failed.join(', ')}`:[p.passed.length&&`${p.passed.join(', ')}`,p.skipped.length&&`could not run: ${p.skipped.join(', ')}`].filter(Boolean).join(' · ')),
  t&&row(t.result==='passed'?'pass':t.result==='failed'?'fail':'skip','Failed tests rerun',`${plural(t.files,'file')} · ${t.result}`),
  r&&row(!r.ran?'skip':r.findings?'fail':'pass','Local review',!r.ran?'no result':r.findings?plural(r.findings,'blocking finding'):'nothing blocking'),
  e.repro&&row(e.repro.after?'pass':'skip','Reproduction',`${e.repro.before||'?'} → ${e.repro.after||'?'}`),
 ].filter(Boolean).join('');
 const shots=(e.shots||[]).map((s,i)=>{const src=`/api/evidence/shot?run=${encodeURIComponent(run.id)}&commit=${encodeURIComponent(commit)}&n=${i}`;return `<a href="${esc(src)}" target="_blank" rel="noopener" title="${esc(s.label||'Screenshot')}"><img src="${esc(src)}" alt="${esc(s.label||'Screenshot')}" loading="lazy"><small>${esc(s.label||'')}</small></a>`;}).join('');
 const picker=all.length>1?themedPick({id:`evidence-${run.id}`,change:'evidencePick',label:'Commit',value:commit,small:true,options:all.map(([c,x])=>({value:c,label:`${c.slice(0,7)}${x.pushed?' · pushed':''}`}))}):`<code>${esc(commit.slice(0,7))}</code>`;
 return `<section class="evidence" aria-label="Evidence for ${esc(commit.slice(0,7))}"><header><strong>Evidence</strong>${picker}<small>${e.pushed?`pushed ${esc(relative(e.pushed))}${e.pr?` to #${esc(e.pr)}`:''}`:'not pushed'}</small></header>${rows?`<ul>${rows}</ul>`:''}${e.repro?.command?`<code class="evidence-cmd" title="Reproduction command">${esc(e.repro.command)}</code>`:''}${shots?`<div class="evidence-shots">${shots}</div>`:''}</section>`;
}
const evidencePick=new Map();
document.addEventListener('error',ev=>{if(ev.target.matches?.('.evidence-shots img'))ev.target.parentNode.remove();},true);
// Spend, status and the definition of done stay in view above the log instead of scrolling away with it.
function runInstruments(run){
 const cards=`${spendGauge(run)}${statusPin(run)}${doneCard(run)}${evidenceCard(run)}`;
 return cards?`<div class="run-instruments">${cards}</div>`:'';
}
function agentTerminal(run){
 const picked=journeySelection.get(run.id),step=picked&&journeySteps(run).find(s=>s.id===picked);
 const entries=(step?step.logs:runLogEntries(run)).filter(e=>e.text).slice(-200);
 return `<section class="agent-terminal-wrap" aria-label="Agent terminal">${runInstruments(run)}<div class="row-between"><strong>${step?`${esc(step.label)} log`:'Log'}</strong>${step?`<button class="link-button" data-do="journeyFollow" data-run="${esc(run.id)}">Show all stages</button>`:run.status==='running'?'<small class="muted">Following live</small>':''}</div>
  <div class="agent-terminal" data-run="${esc(run.id)}" tabindex="0">${agentHeader(run)}${entries.length?entries.map((log,i)=>agentLogEntry(run,log,`term-${run.id}-${log.at||''}-${i}`)).join(''):'<p class="hint">No agent activity recorded yet.</p>'}</div>${steerBox(run)}</section>`;
}
/* A note to the running agent: it goes with the agent's next turn, or now, by stopping the current turn and resuming
   the same conversation with it. Read-only runs cannot resume, so they have no box. */
const steerDrafts=new Map();
function steerBox(run){
 if(run.status!=='running'||run.readOnly||run.kind==='review')return '';
 const id=`steer-${run.id}`,notes=run.notes||[],who=AGENT_NAMES[run.agent]||'Agent';
 const reply=n=>n.state==='sent'&&(run.progress||[]).find(p=>p.kind==='message'&&p.at>=n.sentAt);
 const thread=notes.map(n=>{const r=reply(n),tick=r?'replied':n.state==='sent'?'sent':n.now?'cutting':'queued';
  const label={queued:'Waiting for the agent\'s next turn',cutting:'Stopping the current turn to send it',sent:`Read by ${who} ${relative(n.sentAt)}`,replied:`${who} answered`}[tick];
  return `<li class="steer-you is-${tick}"><p>${esc(n.text)}</p><small>${esc(relative(n.at))}<span class="steer-tick" title="${esc(label)}" aria-label="${esc(label)}">${tick==='queued'||tick==='cutting'?'<i></i>':tick==='sent'?'✓':'✓✓'}</span></small></li>${r?`<li class="steer-agent"><span class="steer-avatar" aria-hidden="true">${esc(who[0])}</span><p>${esc(stripStage(r.text).slice(0,280))}${r.text.length>280?'…':''}</p></li>`:''}`;}).join('');
 return `<div class="steer"><header><strong>Talk to ${esc(who)}</strong><small>it reads a note at its next turn · a note never widens what the run may do</small></header>${notes.length?`<ol class="steer-thread">${thread}</ol>`:''}
  <div class="steer-compose"><textarea class="field" id="${esc(id)}" data-steer="${esc(run.id)}" rows="1" maxlength="2000" aria-label="Note to the agent" placeholder="For example: the docs job is broken on main too, leave it and fix the lint failure first">${esc(steerDrafts.get(run.id)||'')}</textarea>
  <button type="button" class="button steer-send" data-do="steerSend" data-run="${esc(run.id)}" title="Send with the agent's next turn">${icon('send')}<span>Send</span></button><button type="button" class="button ghost steer-now" data-do="steerSend" data-run="${esc(run.id)}" data-now="1" title="Stops the agent's current turn and resumes the same conversation with your note">Interrupt and send</button></div></div>`;
}
function blockCallout(run){
 const b=runBlock(run);if(!b)return '';
 return `<div class="callout topaz run-blocked" role="status">${icon('alert')}<div><strong>${b.access?'GitHub access needed':'Blocked · nothing pushed'}</strong><p>${esc(b.reason||'The agent reported every selected PR as blocked.')}</p>${b.access?'<p>The agent stopped instead of switching access methods. Authorize the NVIDIA organization’s single sign-on for the GitHub connection the agent used (Codex’s GitHub connector, or Configure SSO on your gh token), then retry.</p>':''}</div></div>`;
}
function runBody(run){
 const running=run.status==='running';
 return `${journeyStrip(run)}
 <div class="run-meta"><code>${esc(run.command||runTitle(run))}</code><span>Started ${esc(exactTime(run.startedAt))}</span>${run.finishedAt?`<span>Took ${duration(run.startedAt,run.finishedAt)}</span>`:running?`<span>Running for ${duration(run.startedAt)}</span>`:''}${run.lastActivityAt&&running?`<span>Last activity ${relative(run.lastActivityAt)}</span>`:''}${run.permissions?`<span>${run.permissions.publish?'Push allowed':'Local only'}${run.permissions.merge?' · landing allowed':''}${run.permissions.markReady?' · may mark drafts ready':''}${run.permissions.fullAccess?' · full access':''}</span>`:''}${runAgentLabel(run)?`<span>${esc(runAgentLabel(run))}</span>`:''}</div>
 ${run.error?`<div class="callout ruby">${icon('alert')}<div><strong>What went wrong</strong><p>${esc(run.error)}</p>${/ENOENT/.test(run.error)?`<p>The server could not find ${AGENT_NAMES[run.agent]||'the agent'}. The agent never started.</p>`:''}${run.exitCode!=null?`<small>Exit code ${esc(run.exitCode)}</small>`:''}</div></div>`:''}
 ${blockCallout(run)}
 ${run.projectResult?`<div class="callout ${run.projectResult.outcome==='completed'?'emerald':'topaz'}">${icon(run.projectResult.outcome==='completed'?'check':'alert')}<div><strong>${run.projectResult.outcome==='completed'?'Reported complete':'Reported blocked'}</strong><p>${esc(run.projectResult.summary)}</p></div></div>`:''}
 <div class="report">${runResult(run)}${run.patch?`<h4>Patch</h4><pre class="log">${esc(run.patch)}</pre>`:''}${run.workspace?`<p class="hint">Worktree <code>${esc(run.workspace)}</code></p>`:''}${agentLog(run,runLogEntries(run),'log-'+run.id)}</div>
 ${run.diagnostics?`<details class="report" data-key="diag-${esc(run.id)}" ${isOpen('diag-'+run.id,run.status==='failed')?'open':''}><summary>Diagnostics</summary><pre class="log">${esc(run.diagnostics)}</pre></details>`:''}`;
}
function runCard(run,{heading='Latest run'}={}){
 const [label,tone]=runState(run),running=run.status==='running';
 return `<section class="run-card tone-${tone}" aria-live="${running?'polite':'off'}">
  <header><span class="run-icon">${icon(ACTIONS[runAction(run)]?.icon||'sparkles')}</span><div><small>${esc(heading)}</small><h3>${esc(runTitle(run))}</h3><p>${esc(runExplanation(run))}</p></div><div class="run-head-actions">${badge(label,tone)}${running?`<button class="button ghost small" data-do="stopRun" data-id="${esc(run.id)}">${icon('stop')}Stop</button>`:''}</div></header>
  ${runBody(run)}
 </section>`;
}

/* Launch */
function issueRuns(p,runs=state.runs){return runs.filter(r=>r.kind==='command'&&runInProject(r,p)&&(r.issueTask||['launch','train'].includes(r.action)));}
function issueLaunchBlock(p=project()){return p?.contributionPaused?'Contributions are paused for this project. Triage still works; Launch needs contributions resumed.':p?.repairOnly?'This project allows repairs only. New contributions are disabled.':'';}
// The latest triage and the triage runs it continues: their available issues stay pickable while Research or Launch
// runs come and go.
// A failed or stopped triage hides nothing: the newest running or finished one leads.
const triageHead=runs=>runs.find(r=>r.issueTask==='discover'&&['running','completed'].includes(r.status));
function currentIssueRuns(p){const runs=issueRuns(p),head=triageHead(runs);if(!head)return [];const ids=new Set([head.id,...(head.triageChain||[])]);return runs.filter(r=>ids.has(r.id));}
// A later Research or Launch verdict replaces the triage one, so an issue research blocked is no longer offered.
function laterVerdicts(p){const head=triageHead(issueRuns(p)),since=Date.parse(head?.startedAt||0)||0,out=new Map();
 for(const r of issueRuns(p))if(r.issueTask!=='discover'&&Date.parse(r.startedAt)>=since)for(const i of r.issueShortlist?.issues||[])if(!out.has(i.url))out.set(i.url,i.status);
 return out;}
// A candidate leaves Triage once research or a launch has started on it, or a PR already closes it.
const droppedIssue=url=>Boolean(state.droppedIssues?.[url]);
const handedOff=(p,url)=>state.runs.some(r=>['assess','implement'].includes(r.issueTask)&&runInProject(r,p)&&r.issueUrls?.includes(url))||Boolean(issuePR(url,p.repo));
function eligibleIssues(p){if(issueLaunchBlock(p))return [];const seen=new Set(),later=laterVerdicts(p);return currentIssueRuns(p).filter(r=>r.status==='completed'&&r.issueTask==='discover').flatMap(r=>r.issueShortlist?.issues||[]).filter(i=>i.status==='ready'&&(later.get(i.url)??'ready')==='ready'&&!handedOff(p,i.url)&&!droppedIssue(i.url)&&!seen.has(i.url)&&seen.add(i.url));}
function researchableIssues(p){if(issueLaunchBlock(p))return [];const seen=new Set(),later=laterVerdicts(p);return currentIssueRuns(p).filter(r=>r.status==='completed'&&r.issueTask==='discover').flatMap(r=>r.issueShortlist?.issues||[]).filter(i=>i.status==='needs-assessment'&&!later.has(i.url)&&!handedOff(p,i.url)&&!droppedIssue(i.url)&&!seen.has(i.url)&&seen.add(i.url));}
function pickableIssues(p){return [...eligibleIssues(p),...researchableIssues(p)];}
function policyChips(p,list=p.policy){
 const scope=[p.contributionPaused&&{label:'Contributions paused',meaning:'You paused new contributions here. Warp Speed keeps repairing open PRs but starts no new work.'},p.repairOnly&&{label:'Repair only',meaning:'Warp Speed only maintains your open PRs in this project. Triage and Launch are off.'}].filter(Boolean);
 const all=[...scope,...(list||[])];if(!all.length)return '';
 return `<ul class="policy-chips" aria-label="Project policy">${all.map(l=>`<li><button type="button" class="policy-chip ${l.ai?'ai':''}" data-do="policyInfo" data-label="${esc(l.label)}" data-meaning="${esc(l.meaning||'')}" data-evidence="${esc(l.evidence||'')}" data-ai="${l.ai?'1':''}">${esc(l.label)}</button></li>`).join('')}</ul>`;
}
/* What is good to launch: the latest research that found an issue ready, then the latest triage's ready candidates,
   leaving out anything already launched, being researched, dropped or covered by a PR. GitHub is read again for each
   one, so an issue someone else took since triage drops out. */
const issueWork=(p,url)=>state.runs.filter(r=>runInProject(r,p)&&['assess','implement'].includes(r.issueTask)&&r.issueUrls?.includes(url)).sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt)));
function launchCandidates(p){
 if(issueLaunchBlock(p))return [];
 const out=[],seen=new Set(),gone=url=>droppedIssue(url)||Boolean(issuePR(url,p.repo))||issueWork(p,url).some(r=>r.issueTask==='implement'||r.status==='running');
 const triaged=eligibleIssues(p),quickOf=url=>triaged.find(i=>i.url===url)?.quick;
 for(const r of issueRuns(p).filter(r=>r.issueTask==='assess'&&r.status==='completed'))for(const i of r.issueShortlist?.issues||[])if(!seen.has(i.url)&&seen.add(i.url)&&i.status==='ready'&&!gone(i.url))out.push({...i,...(quickOf(i.url)&&{quick:quickOf(i.url)}),plan:r.id});
 for(const i of triaged)if(!seen.has(i.url)&&seen.add(i.url))out.push(i);
 // Quick wins first: they are the ones likely to reach ready for review in a round or two.
 return out.sort((a,b)=>Boolean(b.quick)-Boolean(a.quick));
}
const issueChecks=new Map(),issueChecking=new Set(),ISSUE_CHECK_MS=5*60*1000;
const issueCheck=url=>{const c=issueChecks.get(url);return c&&Date.now()-c.at<ISSUE_CHECK_MS?c:null;};
async function recheckIssues(p,list){
 const due=list.filter(i=>!issueCheck(i.url)&&!issueChecking.has(i.url));if(!due.length)return;
 due.forEach(i=>issueChecking.add(i.url));
 try{const {issues}=await api('/api/issues/recheck',{project:p.id,numbers:due.map(i=>i.number)}),at=Date.now();
  for(const i of due){const c=issues.find(x=>x.number===Number(i.number));issueChecks.set(i.url,{at,taken:c?.taken||'',error:c?.error||(c?'':'GitHub did not answer for this issue.')});}}
 catch(e){const at=Date.now();due.forEach(i=>issueChecks.set(i.url,{at,taken:'',error:e.message}));}
 finally{due.forEach(i=>issueChecking.delete(i.url));render();}
}
function goodToLaunch(p){const all=launchCandidates(p);recheckIssues(p,all);return {checking:all.some(i=>!issueCheck(i.url)),good:all.filter(i=>issueCheck(i.url)&&!issueCheck(i.url).taken)};}
/* Triage screens issues; its candidate list is the one place to launch what it found: one issue from its own row, the
   ticked ones, or all of them. Issues that need research first start Research from their row. */
const launchTicks=new Map();
// The candidates a Launch button names, or every one when it names none.
const launchPick=(good,urls)=>{const want=String(urls||'').split(' ').filter(Boolean);return want.length?good.filter(i=>want.includes(i.url)):good;};
function triageWorkspace(p){
 const runs=issueRuns(p),triage=runs.filter(r=>r.issueTask==='discover'),busy=issueBlocker(p.repo,'','discover'),block=issueLaunchBlock(p);
 const lastTriage=triage[0],more=lastTriage?.status==='completed'&&triageLeft(lastTriage)?lastTriage:null,{good}=goodToLaunch(p);
 const waiting=launchCandidates(p).filter(i=>!issueCheck(i.url)),research=researchableIssues(p);
 const ticks=new Set([...(launchTicks.get(p.id)||[])].filter(u=>good.some(i=>i.url===u)));launchTicks.set(p.id,ticks);
 const off=block||busy?`disabled title="${esc(block||busy)}"`:'';
 const row=(i,kind)=>{const key=`cand-${p.id}-${i.number}`,open=isOpen(key),err=issueCheck(i.url)?.error;
  const note=kind==='launch'?(i.plan?'Researched on current main':'Passed every triage check')+(err?' · GitHub recheck failed, Launch reads it again':''):kind==='checking'?'Checking on GitHub…':'Research first: triage could not confirm every check';
  const go=kind==='launch'?`<button class="button primary small" data-do="launchGood" data-urls="${esc(i.url)}" ${off}>${icon('rocket')}Launch</button>`:kind==='research'?`<button class="button ghost small" data-do="ijStart" data-url="${esc(i.url)}" ${off}>${icon('book')}Research</button>`:`<button class="button primary small" disabled>${icon('rocket')}Launch</button>`;
  return `<li class="cand cand-${kind}${ticks.has(i.url)?' selected':''}"><span class="cand-tick">${kind==='launch'?`<input type="checkbox" data-change="tickLaunch" value="${esc(i.url)}" aria-label="Select #${esc(i.number)}" ${ticks.has(i.url)?'checked':''}>`:''}</span><a class="num" href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">#${esc(i.number)}</a><div class="cand-main"><span class="title" title="${esc(i.title||'')}">${esc(i.title||i.url)}</span><span class="cand-meta">${i.quick?`<span title="${esc(i.quick.why||'Likely ready for review in one or two repair rounds')}">${badge(`Quick win · ${i.quick.rounds===1?'1 round':'1–2 rounds'}`,'green')}</span>`:''}${i.lane?badge(i.lane,/blocker/i.test(i.lane)?'red':'amber'):''}<span class="muted">${esc(note)}</span></span>${gateChecks(i,p.repo)}</div>${i.reason?`<button type="button" class="link-button cand-why" data-do="toggleDetails" data-key="${esc(key)}" aria-expanded="${open}">${open?'Hide':'Why'}</button>`:'<span></span>'}${go}${open&&i.reason?`<div class="cand-more"><p class="muted">${esc(i.reason)}</p></div>`:''}</li>`;};
 const rows=[...good.map(i=>row(i,'launch')),...waiting.map(i=>row(i,'checking')),...research.map(i=>row(i,'research'))],count=good.length+waiting.length+research.length;
 const find=more?`<button class="button ${count?'ghost':'primary'} small" data-do="triageMore" data-id="${esc(more.id)}" ${busy?'disabled':''} title="Keep screening the ${triageLeft(more)} issues the last triage did not reach until ${TRIAGE_READY} more are ready">${icon('search')}Find ${TRIAGE_READY} more</button>`:`<button class="button ${count?'ghost':'primary'} small" data-do="findIssues" ${busy?'disabled':''}>${icon('search')}${triage.length?'Triage again':'Triage'}</button>`;
 const picked=good.filter(i=>ticks.has(i.url)),bulk=picked.length?`<button class="button primary small" data-do="launchGood" data-urls="${esc(picked.map(i=>i.url).join(' '))}" ${off}>${icon('rocket')}Launch ${plural(picked.length,'selected issue')}</button><button class="link-button" data-do="clearLaunchTicks">Clear</button>`:good.length>1?`<button class="button ghost small" data-do="launchGood" ${off}>${icon('rocket')}Launch all ${good.length}</button>`:'';
 const line=!triage.length?`Warp Speed scans all open issues and discards those claimed by others, covered by another PR or with no details, then screens the rest in depth for ownership, overlap and readiness until ${TRIAGE_READY} are ready. Read-only.`:count?`Each one is still open, unclaimed and without a PR on GitHub. Launch one, or tick several.`:lastTriage?.status==='running'?'Triage is running. Candidates appear here as it finishes.':'No candidates left from the last triage.';
 const historyOpen=isOpen(`thist-${p.id}`,lastTriage?.status==='running');
 return `<section class="panel triage-cands"><header class="panel-head"><h3>Candidates</h3>${count?`<span class="count">${count}</span>`:''}<span class="toolbar-spacer"></span>${bulk}${find}</header>
  <p class="hint cand-line">${esc(line)}</p>
  ${rows.length?`<ul class="cand-list">${rows.join('')}</ul>`:''}
  ${block?`<p class="hint">${icon('alert')}${esc(block)}</p>`:busy?`<p class="hint">${icon('clock')}${esc(busy)}</p>`:''}
 </section>
 ${triageJourney(triage,p)}
 ${triage.length?`<details class="triage-history" data-key="thist-${esc(p.id)}" ${historyOpen?'open':''}><summary>Triage history · ${plural(triage.length,'run')}<span class="muted"> · every screened and ruled-out issue, with the agent log</span></summary>${issueRunTable(triage,p,{key:p.id,title:'Triage runs',first:true})}</details>`:''}`;
}
/* ── Triage journey: each triage run from the issue list, through why issues were ruled out, to the issues it shortlists ── */
const TJ_CFG={kind:'triage',checks:TJ_RULED,stations:TJ_STATIONS};
const TJ_SHOWN=6;
function triageJourney(triage,p){
 const runs=triage.slice(0,TJ_SHOWN);if(!runs.length)return '';
 const entries=runs.map((r,i)=>{const frames=triageFrames(r,{brief:rjBrief}),last=frames.at(-1),lanes=triageLanes(r.issueShortlist?.issues||[]);
  return {id:`triage:${r.id}`,num:runs.length-i,badge:r.startedAt?`${new Date(r.startedAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})}\n${new Date(r.startedAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}`:'Triage',at:r.startedAt,title:r.issueShortlist?.summary?rjBrief(r.issueShortlist.summary,90):'Triage run',chip:last[3],tone:last[4]||'amethyst',running:r.status==='running',frames,checks:lanes,islands:lanes.length?{[TJ_RULED]:lanes}:{},harness:runHarness(r,p.repo,r.issueShortlist?.skills),
   foot:[AGENT_NAMES[r.agent]||r.agent,r.agentModel].filter(Boolean).join(' · '),source:`Triage · ${exactTime(r.startedAt)}`};});
 return rjMarkup(`triage-${p.id}`,entries,{title:'Triage journey',text:'',level:`${p.repo} · real stages`,cfg:TJ_CFG});
}
/* Launch: research, your go-ahead and the launch itself, up to the PR. The PR's own journey then runs in Live and
   Pull requests. */
function issueWorkspace(p){
 const runs=issueRuns(p),work=runs.filter(r=>r.issueTask!=='discover'),busy=issueBlocker(p.repo,'','assess'),block=issueLaunchBlock(p),pickOpen=issuePickOpen(p);
 return `${pickOpen?`<div class="review-top issue-top solo">${issuePickPanel(p,busy,block)}</div>`:`<div class="issue-top-bar"><button type="button" class="button ghost compact issue-pick-open" data-do="toggleIssuePick" aria-expanded="false" title="Look up any issue in ${esc(p.repo)} by number or link">${icon('search')}Pick an issue</button></div>`}
 ${!work.length&&!pickableIssues(p).length?emptyState('rocket','Nothing launched yet','Select candidates in <strong>Triage</strong> and research or start them, or <strong>Pick an issue</strong> to name one yourself.',`<button class="button ghost" data-do="tab" data-value="triage">${icon('search')}Go to Triage</button>`):''}
 ${issueJourney(runs,p)}
 ${launchBoard(work,p,{key:`${p.id}:launch`})}
 ${issueDock(p)}`;
}
/* ── Issue journey: one issue from triage to its PR, built from the triage, research and launch runs that touched it ── */
/* Triage hands an issue to Research; Research ends at Launch, which builds, tests and opens the PR, then hands it to
   Live and Pull requests, which start at the PR. */
const IJ_CFG={kind:'issue',checks:-1,ignite:2,stations:[['book','Research','brief'],['user','You','approve'],['rocket','Launch','to Live']]};
const IJ_PR=2;
/* A blocked issue in a few words: the gate it failed (or the label its reason opens with, for runs that did not record
   gates) and the first sentence of the evidence, with full SHAs cut to seven characters. The full reason stays in the table. */
function blockedWhy(i,repo){
 const text=String(i.reason||'').replace(/\s+/g,' ').trim().replace(/\b([0-9a-f]{7})[0-9a-f]{33}\b/g,'$1');
 const lead=/^([A-Z][\w' -]{2,32}):\s*/.exec(text),gate=failedGate(i,repo)||lead?.[1]||'',rest=lead?text.slice(lead[0].length):text;
 const first=/^(.{12,260}?[.!?])(?=\s|$)/.exec(rest)?.[1]||(rest.length>220?`${rest.slice(0,220).trimEnd()}…`:rest);
 return {gate,why:first.charAt(0).toUpperCase()+first.slice(1)};
}
const IJ_SHOWN=8;
function ijFrames(url,runs,p){
 const has=r=>r.issueUrls?.includes(url)||(r.issueShortlist?.issues||[]).some(i=>i.url===url);
 const entry=r=>(r.issueShortlist?.issues||[]).find(i=>i.url===url);
 const said=r=>String((r.progress||[]).filter(s=>s.kind==='message').at(-1)?.text||'').replace(/\s+/g,' ').trim();
 const res=runs.find(r=>r.issueTask==='assess'&&has(r)),launch=runs.find(r=>r.issueTask==='implement'&&has(r));
 const f=[];
 if(res){const x=entry(res);
  if(res.status==='running')return [[0,'Researching…',rjBrief(said(res))||'The agent is rechecking the issue on current main','now','amethyst']];
  const later=launch&&String(launch.startedAt)>=String(res.startedAt);
  if(x?.status==='blocked'){const {gate,why}=blockedWhy(x,p.repo),frame=[0,`Research blocked${gate?` · ${gate}`:''}`,why,'blocked','ruby'];
   if(!later)return [frame];
   f.push(frame,[1,'You launched it anyway',exactTime(launch.startedAt),'you']);
  }else{
   f.push([0,x?.brief?'Brief ready':'Researched',x?.brief?.explain||x?.reason||'','brief']);
   if(!later)return [...f,[1,'Your turn','Read the brief, then Move forward','your turn','topaz']];
   f.push([1,'You moved forward',exactTime(launch.startedAt),'approved']);
  }
 }else if(launch)f.push([1,'You launched it',`Without research · ${exactTime(launch.startedAt)}`,'you']);
 if(!launch)return f;
 // Launch builds in a worktree, runs the checks and opens the PR; the caption says how far it got.
 const cmds=(launch.progress||[]).filter(s=>s.kind==='command').map(s=>String(s.text).split('\n')[0]),tests=cmds.filter(c=>RJ_VALIDATE.test(c));
 const scripts=[...new Set(tests.flatMap(rjScripts))],work=[cmds.some(c=>/\bgit (worktree|checkout|switch)\b/.test(c))&&'Built in an isolated worktree',tests.length&&`ran ${scripts.slice(0,3).join(', ')||plural(tests.length,'check')}`].filter(Boolean).join(', ');
 const pr=issuePR(url,p.repo);
 if(pr)return [...f,[IJ_PR,`PR #${pr.number} launched to Live`,landed(pr)?'Merged. Its journey to main is in Live.':`${work?`${work}. `:''}Opened${pr.isDraft?' as a draft':''}. CI, review and merge continue in Live and Pull requests.`,landed(pr)?'merged':'launched','emerald',pr.url]];
 if(launch.status==='running')return [...f,[IJ_PR,'Launching…',rjBrief(said(launch))||work||'Building in an isolated worktree','now','amethyst']];
 if(launch.savedWork&&!launch.abandonedAt)return [...f,[IJ_PR,'Launched to Live','Built and checked locally. Publishing continues in Live.','in Live','emerald']];
 if(launch.status!=='completed')return [...f,[IJ_PR,'Launch failed',launch.error||entry(launch)?.reason||'','blocked','ruby']];
 const stop=launchStop(entry(launch)?.reason,url.split('/').pop());
 return [...f,[IJ_PR,stop.caption,stop.text,stop.claim?'claim it':'blocked',stop.claim?'topaz':'ruby']];
}
const issueLink=(pr,url,repo)=>linkedIssues(pr).find(c=>c.url===url||`https://github.com/${repo}/issues/${c.number}`===url);
const issuePRs=(url,repo)=>state.prs.filter(x=>x.repo.toLowerCase()===repo.toLowerCase()&&issueLink(x,url,repo)).sort((a,b)=>String(b.createdAt||b.mergedAt||'').localeCompare(String(a.createdAt||a.mergedAt||'')));
// A landed PR that only referenced the issue fixed part of it: prior work for the next launch, not the issue's PR.
const partialFix=(pr,url,repo)=>landed(pr)&&issueLink(pr,url,repo)?.kind!=='closes';
const issuePR=(url,repo)=>issuePRs(url,repo).find(x=>x.state==='OPEN'||landed(x)&&!partialFix(x,url,repo));
// Earlier merged PRs that fixed part of the issue, from your tracked PRs and what triage, research or launch found.
function priorFixes(url,p){
 const told=issueRuns(p).flatMap(r=>(r.issueShortlist?.issues||[]).filter(i=>i.url===url).flatMap(i=>i.prior||[])).filter(x=>x.state==='merged').map(x=>x.number);
 return [...new Set([...issuePRs(url,p.repo).filter(x=>partialFix(x,url,p.repo)).map(x=>x.number),...told])].sort((a,b)=>a-b);
}
const priorLabel=(url,p)=>{const l=priorFixes(url,p);return l.length?`partial fix ${l.map(n=>`#${n}`).join(', ')} merged`:'';};
const priorBadge=(url,p)=>{const l=priorLabel(url,p);return l?` <span title="${esc('Earlier work on this issue. A new launch builds only what remains.')}">${badge(l,'muted')}</span>`:'';};
// Issues Triage shortlisted that nothing has started yet wait at Research, so the tab shows what comes next.
function handedEntries(p,skip){
 const unsure=new Set(researchableIssues(p).map(i=>i.url));
 return pickableIssues(p).filter(i=>!skip.has(i.url)).map(i=>{const research=unsure.has(i.url);
  return {id:`issue:${i.url}`,url:i.url,act:{kind:'start',research},num:i.number,at:null,title:i.title||'',chip:research?'to research':'ready',tone:research?'topaz':'emerald',running:false,checks:[],
   frames:[[0,research?'Waiting for research':'Ready to start',research?`Triage could not confirm it: ${i.reason||'it needs a look on current main'}. Research rechecks it, then waits for you.`:'Triage found it ready. Research first is on by default, then you approve the build.',research?'to research':'ready',research?'topaz':'emerald',i.url]],
   foot:'',source:'Shortlisted by Triage'};});
}
function issueJourney(runs,p){
 const urls=[...new Set(runs.filter(r=>['assess','implement'].includes(r.issueTask)).flatMap(r=>r.issueUrls||[]))].filter(u=>!droppedIssue(u)).slice(0,IJ_SHOWN);
 const handed=handedEntries(p,new Set(urls)).slice(0,Math.max(0,IJ_SHOWN-urls.length));
 if(!urls.length&&!handed.length)return '';
 const title=url=>runs.flatMap(r=>r.issueShortlist?.issues||[]).find(i=>i.url===url)?.title||'';
 const entries=urls.map(url=>{const frames=ijFrames(url,runs,p),last=frames.at(-1),latest=runs.find(r=>r.issueUrls?.includes(url));
  const res=runs.find(r=>r.issueTask==='assess'&&r.issueUrls?.includes(url)),launch=runs.find(r=>r.issueTask==='implement'&&r.issueUrls?.includes(url));
  const pr=last[0]===IJ_PR&&last[5]&&state.prs.find(x=>x.url===last[5]);
  const act=pr?{kind:'live',pr:pr.id,label:`PR #${pr.number}`}:last[3]==='your turn'&&res?{kind:'go',plan:res.id}:['blocked','claim it'].includes(last[3])&&launch&&res&&String(launch.startedAt)>String(res.startedAt)?{kind:'retry',plan:res.id,why:(launch.issueShortlist?.issues||[]).find(i=>i.url===url)?.reason||launch.error||'',claim:last[1]==='Waiting for your claim'}:last[3]==='in Live'&&launch?.savedWork?{kind:'live',pr:`issue:${url}`,label:`#${url.split('/').pop()}`,saved:true}:null;
  return {id:`issue:${url}`,url,act,num:Number(url.split('/').pop()),at:latest?.startedAt,title:title(url),chip:last[3],tone:last[4]||'amethyst',running:Boolean(latest&&latest.status==='running'),frames,checks:[],
   foot:[AGENT_NAMES[latest?.agent]||latest?.agent,latest?.agentModel].filter(Boolean).join(' · '),source:latest?`Warp Speed ${latest.issueTask==='implement'?'launch':'research'} · ${exactTime(latest.startedAt)}`:''};});
 return rjMarkup(`issue-${p.id}`,[...entries,...handed],{title:'Issue journey',text:'',level:`${p.repo} · real stages`,cfg:IJ_CFG});
}
// The journey landing on a step that is yours raises its action bar, the way a review does at Decision.
let issueDockId=null;const issueDockDismissed=new Set();
function issueDock(p){
 const e=issueDockId&&!issueDockDismissed.has(issueDockId)&&rjRegistry.get(`issue-${p.id}`)?.entries.find(x=>x.id===issueDockId),a=e?.act;if(!a)return '';
 const why=a.kind!=='live'&&(issueLaunchBlock(p)||issueBlocker(p.repo,e.url)),dis=why?`disabled title="${esc(why)}"`:'';
 const main=a.kind==='live'?`<button class="dock-action success" data-do="followLive" data-id="${esc(a.pr)}">${icon('activity')}<span>Follow ${esc(a.label)} in Live</span></button>`
  :a.kind==='start'?`<button class="dock-action primary" data-do="ijStart" data-url="${esc(e.url)}" ${dis}>${icon(a.research?'search':'rocket')}<span>${a.research?'Run Research':'Start'}</span></button>`
  :a.kind==='publish'?`<button class="dock-action primary" data-do="issuePublish" data-id="${esc(a.run)}" ${dis}>${icon(ownWordsRepo(p.repo)?'message':'rocket')}<span>${ownWordsRepo(p.repo)?'Write description &amp; publish':'Publish PR'}</span></button>`
  :`${a.claim?`<a class="dock-action primary" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer" title="Open #${esc(e.num)} on GitHub to post your claim">${icon('message')}<span>Claim on GitHub</span></a>`:''}<button class="dock-action ${a.kind==='retry'?(a.claim?'':'danger'):'primary'}" data-do="launchIssues" data-plan="${esc(a.plan)}" data-url="${esc(e.url)}" ${dis} ${a.claim?'title="Retry once your claim is posted"':''}>${icon(a.kind==='retry'?'refresh':'rocket')}<span>${a.kind==='retry'?'Retry launch':'Move forward'}</span></button>`;
 const brief=a.plan?`<button class="dock-action" data-do="ijShowBrief" data-run="${esc(a.plan)}" data-num="${esc(e.num)}" ${a.kind==='retry'?`data-why="${esc(a.why||'')}"`:''} title="Open the brief and checklist">${icon('book')}<span>${a.kind==='retry'?'Why it stopped':'Read the brief'}</span></button>`:'';
 const drop=a.kind!=='live'?`<button class="dock-action" data-do="dropIssue" data-url="${esc(e.url)}" data-num="${esc(e.num)}" title="Stop working on #${esc(e.num)}. Nothing on GitHub changes.">${icon('x')}<span>Drop</span></button>`:'';
 return `<div class="action-dock issue-dock" role="toolbar" aria-label="Next step for #${esc(e.num)}">
  <div class="dock-count"><strong>#${esc(e.num)}</strong><span>${a.kind==='go'?'Your turn':a.kind==='retry'?(a.claim?'Claim needed':'Launch blocked'):a.kind==='live'?(a.saved?'In Live':'PR opened'):a.kind==='start'?(a.research?'Waiting for research':'Ready to start'):ownWordsRepo(p.repo)?'Needs your PR description':'Ready to publish'}</span></div>
  <div class="dock-actions">${main}${brief}${drop}</div>
  <button class="link-button dock-close" data-do="dismissIssueDock" data-id="${esc(e.id)}" aria-label="Dismiss">${icon('x')}</button>
 </div>`;
}
/* A stopped launch offers Resume, which continues the same agent conversation from the work it left, and Restart, which
   starts a fresh launch on the same issues. Resume needs the conversation the stopped run recorded. */
// Live shows launches from every project, so the project comes from the run, not the page.
const launchProject=r=>project()||state.projects.find(q=>r.projectIds?.includes(q.id))||projectByRepo(r.scope?.[0]||'');
const canResumeLaunch=r=>Boolean(r?.threadId&&r.agent)&&r.status!=='running';
const launchRecovery=(id,resume,cls)=>`${resume?`<button type="button" class="${cls} primary" data-do="resumeLaunch" data-id="${esc(id)}" title="Continue the same agent conversation from where it stopped">${icon('play')}<span>Resume</span></button>`:''}<button type="button" class="${cls}${resume?'':' primary'}" data-do="retryLaunch" data-id="${esc(id)}" title="Start a fresh launch on the same issues">${icon('refresh')}<span>Restart</span></button>`;
// Live: once the orb lands, the PR's next step that is yours rises as an action bar, as Review does at Decision.
let liveDockKey=null;const liveDockDismissed=new Set();
const agentOnPR=pr=>state.runs.some(r=>r.status==='running'&&!sideRun(r)&&r.prIds?.includes(pr.id));
function liveAct(entry){
 const pr=entry.pr,f=entry.frame,s=f.step;
 if(entry.saved){const own=ownWordsRepo(pr.repo);return {kind:'publish',run:entry.run.id,own,why:f.caption,head:own?'needs your PR description':'is saved locally, not published'};}
 if(entry.halted)return {kind:'resumeLaunch',run:entry.run.id,resume:canResumeLaunch(entry.run),why:f.caption,head:'stopped before opening a PR'};
 if(entry.issue)return null;
 // Another agent owns a watched PR, so Warp Speed offers only the read-only explanation.
 if(pr.watch)return liveFailing(entry)&&!f.round?{kind:'explain',why:f.caption,head:'is failing'}:null;
 // A launch or Repair still on the PR can push again, so nothing is yours until it finishes.
 if(agentOnPR(pr))return null;
 if(pr.isDraft&&/mark ready/i.test(f.status||''))return {kind:'ready',why:f.caption,head:'is ready to leave draft'};
 if(s&&s.kind!=='note')return {kind:s.kind,label:s.label,why:s.title,head:s.head||(s.kind==='repair'?'needs a repair':s.kind==='review'?'is ready for human review':s.kind==='rerun'?'has a gate run that crashed':'needs a comment')};
 // A reviewer is already asked, so the step left here is the before and after test, or running it again.
 if(prReady(pr)&&state.capabilities?.beforeAfter&&!testingSettled(pr))return {kind:'testing',why:f.caption,head:'is ready for review'};
 // During a local repair round the failure belongs to the pushed commit the repair started from, so there is nothing to explain yet.
 // An agent still on the PR, such as a Goal between rounds, will act on the failure, so the bar waits for it to finish.
 if(liveFailing(entry)&&!f.round)return {kind:'explain',why:f.caption,head:'is failing'};
 return null;
}
function liveDock(entry,a){
 const id=esc(entry.pr.id),busy=['repair','ready'].includes(a.kind)&&isBusy([entry.pr.repo],[entry.pr.id]),dis=busy?`disabled title="${esc(busyText([entry.pr.repo],[entry.pr.id]))}"`:'';
 const testBtn=state.capabilities?.beforeAfter?(t=>`<button class="dock-action${a.kind==='testing'?' primary':''}" data-do="runEvidence" data-id="${id}" ${t?'disabled':''} title="Run the scenario the PR changes on its base and on its head, and save the pictures and a comment in its Testing lane to download and post. Nothing is posted.">${icon('camera')}<span>${t?'Testing…':testingSettled(entry.pr)?'Test again':'Start testing'}</span></button>${!t&&(r=>r?.images?.length||r?.comment||r?.problem)(testingFor(entry.pr))?`<button class="dock-action" data-do="openTesting" data-id="${id}">${icon('file')}<span>View test result</span></button>`:''}`)(evidenceRun(entry.pr)):'';
 const main=a.kind==='testing'?testBtn:a.kind==='resumeLaunch'?launchRecovery(a.run,a.resume,'dock-action')
  :a.kind==='publish'?`<button class="dock-action primary" data-do="issuePublish" data-id="${esc(a.run)}" ${isBusy()?'disabled':''}>${icon(a.own?'message':'rocket')}<span>${a.own?'Write description &amp; publish':'Publish PR'}</span></button>`
  :a.kind==='ready'?`<button class="dock-action primary" data-do="retryRepair" data-id="${id}" ${dis} title="Take it out of draft, then carry it through CodeRabbit and E2E; ready for review only once every station through E2E is green">${icon('wrench')}<span>Repair</span></button><button class="dock-action" data-do="liveMarkReady" data-id="${id}" ${dis}>${icon('check')}<span>Mark ready only</span></button>`
  :a.kind==='repair'?`<button class="dock-action primary" data-do="retryRepair" data-id="${id}" ${dis}>${icon('wrench')}<span>Repair</span></button>`
  :a.kind==='review'?`<button class="dock-action success" data-do="openRequestReview" data-id="${id}">${icon('eye')}<span>Request review</span></button>${testBtn}`
  :a.kind==='rerun'?`<button class="dock-action primary" data-do="retryRepair" data-id="${id}" ${dis} title="Repair reruns the crashed gate's failed jobs without spending a repair round, then carries the PR on from its result">${icon('wrench')}<span>Repair</span></button>`
  :a.kind==='comment'?`<button class="dock-action primary" data-do="askComment" data-id="${id}">${icon('message')}<span>${esc(a.label)}</span></button>`
  :`<button class="dock-action primary" data-do="explainFailure" data-id="${id}">${icon('search')}<span>Why is it failing</span></button>`;
 return `<div class="action-dock live-dock" role="toolbar" aria-label="Next step for #${esc(entry.pr.number)}">
  <div class="dock-count"><strong>#${esc(entry.pr.number)}</strong><span title="${esc(a.why||'')}">${esc(a.head)}</span></div>
  <div class="dock-actions">${main}</div>
  <button class="link-button dock-close" data-do="dismissLiveDock" aria-label="Dismiss">${icon('x')}</button>
 </div>`;
}
function liveDockAt(entry){
 const cur=document.querySelector('.live-dock');
 if(ui.page!=='workspace'||ui.tab!=='live'||jl.livePr!==entry.pr.id){cur?.remove();return;}
 const a=liveAct(entry),key=a&&`${entry.pr.id}:${a.kind}:${entry.pr.headRefOid}`;
 if(!a||liveDockDismissed.has(key)){cur?.remove();liveDockKey=null;return;}
 // The same bar for the same head stays put: re-renders replace it without the slide-in, so it never pops up again.
 const same=liveDockKey===key;cur?.remove();liveDockKey=key;
 document.getElementById('workspace-panel')?.insertAdjacentHTML('beforeend',liveDock(entry,a));
 if(same)document.querySelector('.live-dock')?.classList.add('settled');
}
function ijDockAt(key,e,step){
 if(step!==e.frames.length-1||!e.act||issueDockId===e.id||issueDockDismissed.has(e.id))return;
 const p=project();if(!p||key!==`issue-${p.id}`)return;
 issueDockId=e.id;document.querySelector('.issue-dock')?.remove();
 document.getElementById('workspace-panel')?.insertAdjacentHTML('beforeend',issueDock(p));
}
/* An issue the user names directly. Warp Speed shows the live GitHub state; Launch still rechecks ownership, overlap and
   every project gate before coding, so picking is a choice, not a waiver. */
const issuePicks=new Map();
// Kubernetes-org repositories assign through Prow, so the claim starts with /assign there.
const prowRepo=repo=>/^kubernetes(-sigs|-csi|-client)?\//i.test(repo||'');
function claimSection(p,issue){
 return `${switchRow('assign',false,'Assign the issue to me','On: Warp Speed assigns #'+esc(issue.number)+' to you on GitHub once its PR lands, never before. Off: the assignees stay as they are.')}${claimComment(p,issue)}`;
}
function claimComment(p,issue){
 if(p.policy?.some(l=>l.id==='ai-no-replies'))return `${switchRow('claim',false,'Post a claim comment first','On: Warp Speed posts the comment you write below on #'+esc(issue.number)+' as you before work starts. Off: nothing is posted.')}<label class="claim-text"><span>Claim comment</span><textarea name="claimText" rows="4" maxlength="2000" placeholder="${prowRepo(p.repo)?'/assign':''}"></textarea><small class="muted">This project does not allow AI-written community comments, so write this one yourself.${prowRepo(p.repo)?' /assign on its own line assigns the issue to you.':''}</small></label>`;
 const text=`${prowRepo(p.repo)?'/assign\n\n':''}I'd like to work on this. I'll open a PR with a test that covers the fix and link it here.`;
 return `${switchRow('claim',false,'Post a claim comment first','On: Warp Speed posts the comment below on #'+esc(issue.number)+' as you before work starts, so others can see it is taken. Off: nothing is posted.')}<label class="claim-text"><span>Claim comment</span><textarea name="claimText" rows="4" maxlength="2000">${esc(text)}</textarea></label>`;
}
const issuePickOpen=p=>{const pick=issuePicks.get(p.id);if(pick?.query||pick?.issue)return true;try{return localStorage.getItem('warpspeed-issue-pick')==='open';}catch{return false;}};
function pickedIssueBlock(i,block){
 if(block)return block;
 if(i.state!=='open')return `#${i.number} is closed.`;
 if(i.assignees.length&&!i.mine)return `Assigned to ${i.assignees.join(', ')}. Warp Speed does not take over someone else's issue.`;
 if(i.gates.length)return `Labelled ${i.gates.join(', ')}. A maintainer must clear ${i.gates.length>1?'these labels':'this label'} or approve the direction before work starts.`;
 return '';
}
function issuePickPanel(p,busy,block){
 const pick=issuePicks.get(p.id)||{},i=pick.issue,why=i&&pickedIssueBlock(i,block);
 const owner=i?i.mine?badge('Assigned to you','green'):i.assignees.length?badge(`Assigned to ${i.assignees.join(', ')}`,'amber'):badge('Unassigned','muted'):'';
 const card=i?`<div class="issue-pick-card">
   <div class="issue-pick-title"><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">#${esc(i.number)}</a><strong>${esc(i.title)}</strong></div>
   <div class="issue-pick-meta">${i.state==='open'?'':badge('Closed','muted')}${owner}${epicTag(i.epic)}${i.gates.map(g=>badge(g,'amber')).join('')}${i.labels.filter(l=>!i.gates.includes(l)).slice(0,6).map(l=>`<span class="tag tone-muted">${esc(l)}</span>`).join('')}</div>
   ${why?`<p class="hint">${icon('alert')}${esc(why)}</p>`:`<p class="hint">Launch rechecks linked PRs, overlap and the project’s rules before any code changes, and stops with the reason if one fails.</p>`}
   <div class="issue-pick-actions">${!i.mine&&!i.assignees.length&&i.state==='open'&&!block?`<button class="button ghost" data-do="assignIssue" data-number="${esc(i.number)}" ${pick.assigning?'disabled':''}>${icon('user')}${pick.assigning?'Assigning…':'Assign to me'}</button>`:''}<button class="button primary" data-do="launchIssues" data-url="${esc(i.url)}" ${why||busy||issueBlocker(p.repo,i.url)?'disabled':''} title="${esc(busy||issueBlocker(p.repo,i.url)||why||'')}">${icon('rocket')}Launch #${esc(i.number)}</button></div>
  </div>`:'';
 return `<aside class="panel issue-pick">
  <header class="panel-head"><h3>Pick an issue</h3><button type="button" class="icon-button issue-pick-close" data-do="toggleIssuePick" aria-expanded="true" aria-label="Hide Pick an issue" title="Hide">${icon('x')}</button></header>
  <p class="hint">Enter an issue number or link. Assigning it to you shows others you are working on it.</p>
  <form id="issue-pick-form" class="input-row"><input class="field" name="issue" required autocomplete="off" placeholder="12270 or https://github.com/${esc(p.repo)}/issues/12270" value="${esc(pick.query||'')}" aria-label="Issue number or link"><button class="button ghost" type="submit" ${pick.loading?'disabled':''}>${icon('search')}${pick.loading?'Looking up…':'Look up'}</button></form>
  ${pick.error?`<p class="error-text" role="alert">${esc(pick.error)}</p>`:''}
  ${card}
 </aside>`;
}
const TRIAGE_READY=5;
// Scan discards the issues settled at a glance; Screen checks the candidates left in depth.
function screeningLine(pool,own,issues,done){
 const blank=new Set((pool?.blank||[]).map(b=>b.number)),ruled=own.filter(i=>i.skipped).length+blank.size,deep=own.filter(i=>!i.skipped&&!blank.has(i.number)).length;
 const picked=issues.filter(i=>i.status==='ready'||done&&i.status==='needs-assessment').length;
 return [`${done?'Scanned':'Screening'} ${plural(pool?.listed||own.length,'issue')}`,ruled?`${ruled} ruled out as taken`:'',`${deep} checked in depth, ${picked} of ${TRIAGE_READY} ${done?'shortlisted':'ready'}`].filter(Boolean).join(' · ');
}
const triageLeft=run=>run.issuePool?Math.max(0,run.issuePool.candidates-(run.issueShortlist?.issues||[]).length):0;
function issueRunResult(run){
 if(run.status==='running')return 'In progress';
 const checked=run.issueShortlist?.issues||[];
 if(run.issueTask==='implement'&&checked.length&&checked.every(i=>i.status==='blocked'))return `Blocked · ${plural(checked.length,'issue')}`;
 if(run.status==='stopped')return 'Stopped before completion';
 if(run.status==='failed')return 'Could not complete';
 if(run.status==='interrupted')return 'Interrupted';
 if(!run.issueShortlist)return run.issueTask==='implement'?'Finished · read the report':'No issue list returned';
 const issues=run.issueShortlist.issues||[],ready=issues.filter(i=>i.status==='ready').length;
 if(run.issueTask==='assess')return issues.some(i=>i.brief)?`Brief ready · ${ready?'waiting for you':'blocked'}`:'Researched · no brief returned';
 if(run.issueTask==='implement'&&issues.length&&issues.every(i=>i.status==='blocked'))return `Blocked · ${plural(issues.length,'issue')}`;
 const pool=run.issuePool,rest=triageLeft(run);
 // Every listed issue is shortlisted or ruled out; issues assigned to others or covered by their PR count as ruled out.
 // Runs before skipped issues were kept list them only as counts.
 const short=issues.filter(i=>i.status!=='blocked').length,unlisted=issues.some(i=>i.skipped)?0:(pool?.assigned||0)+(pool?.hasPR||0),out=issues.length-short+unlisted;
 return [pool?.listed&&`${pool.listed} listed`,`${short} shortlisted`,`${out} ruled out`,pool?.checkedBefore&&`${pool.checkedBefore} unchanged since an earlier triage`,rest&&`${rest} not reached`].filter(Boolean).join(' · ');
}
// The PRs a launch opened or continued: named by it or linked to its issues, and never one that predates it.
const launchPRs=(run,p)=>{const told=launchPRNumbers(run);return state.prs.filter(x=>x.repo.toLowerCase()===p.repo.toLowerCase()&&(told.includes(x.number)||(run.issueUrls||[]).some(u=>issueLink(x,u,p.repo)))&&launchOwnsPR(run,x));};
const launchPRFor=(run,url,p)=>launchPRs(run,p).find(x=>issueLink(x,url,p.repo)||run.issueUrls?.length===1);
/* Where one issue of a research or launch run stands: a label and tone, a short why, its one next step and how the tab
   tallies it (you, running, done or blocked). A launch commits one issue at a time, because each commit continues the
   same agent conversation. */
function issueLine(run,u,p){
 const i=(run.issueShortlist?.issues||[]).find(x=>x.url===u),n=String(u).split('/').pop(),why=i?.status==='blocked'?blockedWhy(i,p.repo).why:'';
 if(run.status==='running')return {label:run.issueTask==='assess'?'Researching':run.userCommitMessage?'Committing':'Launching',running:true,cat:'running'};
 if(run.issueTask==='assess')return i?.brief&&i.status==='ready'?{label:'Brief ready',tone:'green',note:i.brief.explain,cat:'you'}:i?.status==='blocked'?{label:'Blocked',tone:'amber',note:why,cat:'blocked'}:run.status==='failed'?{label:'Failed',tone:'red',note:run.error,cat:'blocked'}:{label:i?'No brief':'Not checked',tone:'muted',cat:'blocked'};
 const done=commitRunFor(run,u),pr=launchPRFor(run,u,p)||(done&&launchPRFor(done,u,p));
 if(pr)return {label:`PR #${pr.number} ${landed(pr)?'merged':pr.isDraft?'draft':'open'}`,tone:'green',href:pr.url,cat:'done'};
 if(commitHandover(run,u)){const busy=state.runs.find(x=>x.resumeRunId===run.id&&x.userCommitMessage&&x.status==='running'),off=busy?`disabled title="${esc(`Warp Speed is committing ${busy.commitIssueUrl?'#'+busy.commitIssueUrl.split('/').pop():'another issue'}. Wait for it to finish.`)}"`:isBusy()?'disabled':'';
  const last=lastTry(run,u);
  return {label:last?'Not committed':'Your turn',tone:last?'amber':'blue',note:busy?'Waits until the other commit finishes.':last?`Not committed: ${last.why} Your message is kept.`:'Built and checked. Write the commit message in your own words.',cat:'you',action:`<button type="button" class="button small primary" data-do="issueCommit" data-id="${esc(run.id)}" data-issue="${esc(u)}" aria-label="${last?'Review your commit message again':'Write commit message'} for #${esc(n)}" ${off}>${icon('message')}<span>${last?'Review and retry':'Write commit message'}</span></button>`};}
 if(done)return done.status==='running'?{label:'Committing',running:true,cat:'running'}:{label:'Committed',tone:'green',note:'Committed with your message. Publish it from its own row.',cat:'done'};
 const saved=run.savedWork&&!run.abandonedAt&&(run.issueUrls?.length===1||handoversOf(run).some(h=>h.issueUrl===u&&h.path===run.savedWork.path)||String(run.savedWork.path||'').endsWith(`issue-${n}`));
 if(saved)return {label:'Built',tone:'green',note:'Built and checked locally. Publishing continues in Live.',cat:'you',action:`<button type="button" class="button small" data-do="followLive" data-id="${esc(`issue:${u}`)}">${icon('activity')}<span>Follow in Live</span></button>`};
 if(run.status==='stopped'||run.status==='interrupted')return {label:'Stopped',tone:'muted',note:run.error,cat:'blocked'};
 if(run.status==='failed')return {label:'Failed',tone:'red',note:run.error,cat:'blocked'};
 return i?.status==='blocked'?{label:'Blocked',tone:'amber',note:why,cat:'blocked'}:{label:i?.status==='ready'?'Ready':'Not checked',tone:'muted',note:i?.reason,cat:i?.status==='ready'?'done':'blocked'};
}
/* A unified diff split by file, each line numbered from its hunk header. Tests and generated files start folded, so the
   change itself reads first. */
const DIFF_GENERATED=/(^|\/)(zz_generated[^/]*|[^/]*\.pb(\.gw)?\.go|[^/]*_generated\.\w+|mocks?\.go|mock_[^/]+|go\.sum|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock)$|(^|\/)(vendor|generated|__generated__)\//i;
const DIFF_TEST=/(^|\/)(tests?|testing|testdata|__tests__|e2e)\/|_test\.\w+$|\.(test|spec)\.\w+$|(^|\/)test_[^/]+$/i;
function diffFiles(text){
 return String(text||'').split(/^(?=diff --git )/m).filter(s=>s.startsWith('diff --git ')).map(s=>{
  const name=(/^\+\+\+ b\/(.+)$/m.exec(s)||/^--- a\/(.+)$/m.exec(s)||/^diff --git a\/.+? b\/(.+)$/m.exec(s)||[])[1]||'file',rows=[];let o=0,n=0,add=0,del=0;
  for(const t of s.slice(s.search(/^@@/m)<0?s.length:s.search(/^@@/m)).split('\n')){
   const hunk=/^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(t);
   if(hunk){o=Number(hunk[1]);n=Number(hunk[2]);rows.push({k:'hunk',t});}else if(t[0]==='+'){add++;rows.push({k:'add',n:n++,t});}else if(t[0]==='-'){del++;rows.push({k:'del',o:o++,t});}else if(t[0]==='\\')rows.push({k:'note',t});else if(t[0]===' ')rows.push({k:'ctx',o:o++,n:n++,t});
  }
  const status=/^new file mode/m.test(s)?'New':/^deleted file mode/m.test(s)?'Deleted':/^rename from/m.test(s)?'Renamed':/^Binary files/m.test(s)?'Binary':'';
  return {name,rows,add,del,status,kind:DIFF_GENERATED.test(name)?'Generated':DIFF_TEST.test(name)?'Test':''};});
}
function diffView(d){
 const files=diffFiles(d.diff);if(!files.length)return '<p class="hint">This worktree has no uncommitted changes.</p>';
 const count=(a,b)=>`<span class="diff-count"><span class="add">+${a}</span><span class="del">-${b}</span></span>`,all=k=>files.reduce((a,f)=>a+f[k],0);
 const file=f=>{const cut=f.name.lastIndexOf('/')+1;return `<details class="diff-file" ${f.kind?'':'open'}><summary>${icon('right')}<span class="diff-name" title="${esc(f.name)}"><span class="muted">${esc(f.name.slice(0,cut))}</span>${esc(f.name.slice(cut))}</span>${[f.status,f.kind].filter(Boolean).map(k=>`<span class="diff-tag">${k}</span>`).join('')}${count(f.add,f.del)}</summary><div class="diff-body" tabindex="0" role="region" aria-label="Changes in ${esc(f.name)}"><div class="diff-lines">${f.rows.map(r=>`<div class="dl ${r.k}"><span class="ln">${r.o??''}</span><span class="ln">${r.n??''}</span><code>${esc(r.t)||' '}</code></div>`).join('')}</div></div></details>`;};
 return `<div class="diff-head"><span>${plural(files.length,'file')} changed ${count(all('add'),all('del'))}</span><span class="toolbar-spacer"></span><button type="button" class="link-button" data-do="diffAll" data-open="1">Expand all</button><button type="button" class="link-button" data-do="diffAll" data-open="0">Collapse all</button></div>${d.truncated?`<p class="diff-cut">${icon('alert')}<span>The diff is longer than 400 KB, so it stops here. Open the worktree in Cursor to read the rest.</span></p>`:''}${files.map(file).join('')}`;
}
// Every fact the dialog shows, as one plain text for the user's own notes or editor. Facts and rules only, no wording.
function commitBundle(c){
 const files=diffFiles(c.diff?.diff),fence='`'.repeat(Math.max(3,...(String(c.diff?.diff||'').match(/`+/g)||[]).map(x=>x.length+1)));
 const part=(title,lines,sep='\n')=>{const body=lines.flat().filter(x=>typeof x==='string'&&x).join(sep);return body?`## ${title}\n${body}`:'';};
 return [`# Commit message facts for #${c.number}`,
  part('Issue',[`#${c.number} ${c.title||''}`.trim(),c.url,c.summary&&`\n${c.summary}`]),
  part('Branch and worktree',[`Branch: ${c.branch||'unknown'}`,c.path&&`Worktree: ${c.path}`]),
  part('What Warp Speed changed',[c.told.map(([from,text])=>`${from}:\n${text}`),c.checklist?.length&&['Checklist:',...c.checklist.map((x,i)=>`${i+1}. ${x}`)].join('\n'),c.prior?.length&&['Earlier PRs:',...c.prior.map(x=>`- #${x.number} ${x.state}: ${x.fixed||''}`.trimEnd())].join('\n')],'\n\n'),
  part('Checks and tests',[c.gates?.length&&['Checks:',...c.gates.map(g=>`- ${g}`)].join('\n'),c.notes.length&&`What the agent recorded while it built and tested${c.shared?' (these notes cover every issue in this launch)':''}:\n\n${c.notes.join('\n\n')}`],'\n\n'),
  part('Changed files',c.diff?files.map(f=>`- ${f.name} +${f.add} -${f.del}${[f.status,f.kind].filter(Boolean).map(k=>` [${k}]`).join('')}`):[c.diffError?`The diff could not be read: ${c.diffError}`:'No diff to show.']),
  part('Diff',c.diff?[c.diff.truncated?'The diff is longer than 400 KB, so it stops here. Open the worktree to read the rest.':'',`${fence}diff\n${String(c.diff.diff).replace(/\n$/,'')}\n${fence}`]:[]),
  part('Commit rules',[c.policy,...c.rules.map(r=>`- ${r}`)])].filter(Boolean).join('\n\n')+'\n';
}
const clipText=(t,n)=>{t=String(t||'').replace(/\s+/g,' ').trim();return t.length>n?`${t.slice(0,n-1)}…`:t;};
/* A blocked launch is worth retrying once someone has said something new on its issue; a launch that errored or was
   stopped always is. New comments are read from GitHub once per run every ten minutes. */
const launchNews=new Map();
/* A launch's issues waiting for the commit message the user writes, each until a resume carrying the message for that
   issue runs or succeeds. Older runs kept one handover, and their resumes named no issue: those took that one. */
const handoversOf=r=>r.handovers||(r.handover?.kind==='commit-message'?[r.handover]:[]);
// A commit run that finished without committing (the agent stopped on a finding) leaves the issue waiting, with its reason.
const commitTries=(r,url)=>state.runs.filter(x=>x.resumeRunId===r.id&&x.userCommitMessage&&(x.commitIssueUrl||handoversOf(r)[0]?.issueUrl)===url).sort((a,b)=>String(a.startedAt).localeCompare(String(b.startedAt)));
const uncommitted=x=>['failed','stopped','interrupted'].includes(x.status)||x.status==='completed'&&!x.savedWork&&!x.openedPRs?.length;
const commitRunFor=(r,url)=>commitTries(r,url).find(x=>!uncommitted(x));
const lastTry=(r,url)=>{const x=commitTries(r,url).at(-1);return x&&uncommitted(x)?{run:x,why:(x.issueShortlist?.issues||[]).find(i=>i.url===url)?.reason||x.error||'The commit run ended without a commit.'}:null;};
const commitHandover=(r,url)=>r.status==='completed'&&!r.abandonedAt&&handoversOf(r).some(h=>h.issueUrl===url&&!(r.savedWork&&r.savedWork.path===h.path))&&!commitRunFor(r,url);
const launchBlocked=r=>r.issueTask==='implement'&&r.status==='completed'&&(r.issueShortlist?.issues||[]).length&&r.issueShortlist.issues.every(i=>i.status==='blocked');
function loadLaunchNews(p,runs){
 const due=runs.filter(r=>launchBlocked(r)&&r.finishedAt&&!(Date.now()-(launchNews.get(r.id)?.at||0)<6e5));if(!due.length)return;
 for(const r of due)launchNews.set(r.id,{at:Date.now(),data:launchNews.get(r.id)?.data});
 const items=due.flatMap(r=>(r.issueUrls||[]).map(u=>({number:Number(u.split('/').pop()),since:r.finishedAt,run:r.id})));
 api('/api/issues/since',{project:p.id,items}).then(out=>{for(const r of due){const ns=(r.issueUrls||[]).map(u=>out[Number(u.split('/').pop())]).filter(Boolean);
  launchNews.set(r.id,{at:Date.now(),data:{comments:ns.reduce((a,x)=>a+x.comments,0),by:[...new Set(ns.flatMap(x=>x.by))]}});}render();}).catch(()=>{});
}
/* QA standing of an issue from its labels (QA test blocker, release blocker, QA filed), read in batches and kept ten
   minutes, so a PR or launch row says whether it is QA work without anyone asking. */
const issueQa=new Map(),qaWanted=new Map();let qaTimer=null;
function qaTag(repo,n){
 const key=`${String(repo).toLowerCase()}#${n}`,hit=issueQa.get(key);
 if(!hit||Date.now()-hit.at>6e5){const p=state.projects.find(x=>x.repo?.toLowerCase()===String(repo).toLowerCase()&&x.provider==='github');
  if(p&&!hit?.asked){issueQa.set(key,{...hit,at:hit?.at||0,asked:true});qaWanted.set(p.id,new Set([...(qaWanted.get(p.id)||[]),Number(n)]));clearTimeout(qaTimer);qaTimer=setTimeout(loadQa,50);}}
 const qa=hit?.qa;
 return qa?`<span class="qa-tag" title="${esc(`#${n} is labelled ${qa.labels.join(', ')}`)}">${badge(qa.label,qa.tier==='filed'?'amber':'red')}</span>`:'';
}
const QA_TIERS=[['test-blocker','QA test blocker',/^qa test blocker$/i],['release-blocker','Release blocker',/^recommended blocker$/i],['filed','QA filed',/^nv qa$/i]];
const qaOf=labels=>{const hit=QA_TIERS.find(([,,re])=>labels.some(l=>re.test(l)));return hit?{tier:hit[0],label:hit[1],labels:labels.filter(l=>QA_TIERS.some(([,,re])=>re.test(l)))}:null;};
// A server started before the batched read existed answers it with 404; the single-issue lookup has the labels too.
const qaOne=(project,n)=>api('/api/issues/lookup',{project,issue:String(n)}).then(x=>qaOf(x.labels||[]),()=>null);
function loadQa(){
 const asks=[...qaWanted];qaWanted.clear();
 for(const [project,nums] of asks){const p=state.projects.find(x=>x.id===project);if(!p)continue;
  const put=out=>{for(const n of nums)issueQa.set(`${p.repo.toLowerCase()}#${n}`,{at:Date.now(),qa:out[n]||null});render();};
  api('/api/issues/qa',{project,numbers:[...nums]}).then(put)
   .catch(async()=>{const out={};for(const n of nums)out[n]=await qaOne(project,n);put(out);});}
}
/* Triage runs list in the Triage tab, newest first and open. Research and launch runs have their own board below. */
function issueRunTable(runs,p,{key,title,first}){
 if(!runs.length)return '';
 const showOlder=olderIssueRuns.has(key),shown=showOlder?runs:runs.slice(0,1),older=runs.length-shown.length;
 const canDelete=r=>r.status!=='running'&&r.issueTask==='discover',deletable=runs.filter(canDelete).map(r=>r.id);
 const step=r=>r.issueTask==='discover'?'Triage issues':esc(ACTIONS[r.action]?.label||r.action);
 const result=r=>r.status==='running'?'<span class="run-status-running" role="status"><i aria-hidden="true"></i>In progress</span>':esc(issueRunResult(r));
 const menu=(r,i,expanded)=>{const items=[`<button type="button" role="menuitem" data-do="toggleIssueRun" data-id="${esc(r.id)}" data-first="${first&&i===0?1:''}" aria-expanded="${expanded}">${icon(expanded?'up':'down')}${expanded?'Hide details':'Details'}</button>`];
  if(r.status==='running')items.push(`<button type="button" role="menuitem" class="danger" data-command-stop="${esc(r.id)}">${icon('stop')}Stop</button>`);
  if(canDelete(r))items.push(`<button type="button" role="menuitem" class="danger" data-do="deleteTriage" data-ids="${esc(r.id)}">${icon('trash')}Delete</button>`);
  return `<details class="row-menu" data-key="rmenu-${esc(r.id)}" ${isOpen('rmenu-'+r.id)?'open':''}><summary class="icon-button small" aria-label="Actions" title="Actions">${icon('more')}</summary><div class="row-menu-pop" role="menu">${items.join('')}</div></details>`;};
 return `<section class="panel issue-run-history"><header class="panel-head"><h3>${title}</h3><span class="count">${runs.length}</span>${deletable.length>1?`<span class="toolbar-spacer"></span><button class="button ghost small delete-runs" data-do="deleteTriage" data-ids="${esc(deletable.join(' '))}">${icon('trash')}Delete all</button>`:''}</header><div class="table-scroll"><table class="data-table"><thead><tr><th>Started</th><th>Run</th><th>Result</th><th>Harness</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${shown.map((r,i)=>{const expanded=r.status==='running'||(first&&i===0?!expandedIssueRuns.has('closed:'+r.id):expandedIssueRuns.has(r.id));
  return `<tr class="${expanded?'open':''}"><td>${esc(exactTime(r.startedAt))}</td><td>${step(r)}</td><td>${result(r)}</td><td><div class="harness-box">${runHarness(r,p.repo,r.issueShortlist?.skills)}</div></td><td class="issue-run-actions">${menu(r,i,expanded)}</td></tr>${expanded?`<tr class="issue-run-expanded" id="issue-run-${esc(r.id)}"><td colspan="5"><div class="issue-run-detail">${issueRunDetails(r,p)}</div></td></tr>`:''}`;}).join('')}</tbody></table></div>${older||showOlder?`<footer class="issue-run-older"><button class="link-button" data-do="toggleOlderIssueRuns" data-key="${esc(key)}" aria-expanded="${showOlder}">${showOlder?'Show fewer':`Show ${plural(older,'older run')}`} ${icon(showOlder?'up':'down')}</button></footer>`:''}</section>`;
}
/* Research and launch runs in the Research tab. Each run is a group with its date, agent and overall state, and each of
   its issues a line with its own state, checks and next step, so an action always sits beside the issue it is for. */
const gateSum=i=>{if(!i?.gates)return '';const v=Object.values(i.gates),c=k=>v.filter(x=>x===k).length,parts=[['pass','✓','green'],['fail','✕','red'],['unsure','?','amber']].filter(([k])=>c(k));
 return `<span class="gate-sum" title="${esc(`${c('pass')} of ${v.length} checks pass`)}">${parts.map(([k,m,tone])=>`<b class="tone-${TONES[tone]}"><i aria-hidden="true">${m}</i>${c(k)}</b>`).join('')}<span class="sr-only">${c('pass')} of ${v.length} checks pass</span></span>`;};
function launchBoard(runs,p,{key}){
 if(!runs.length)return '';
 const showOlder=olderIssueRuns.has(key),keep=Math.max(4,runs.filter(r=>r.status==='running').length),shown=showOlder?runs:runs.slice(0,keep),older=runs.length-shown.length;
 const titles=new Map(state.runs.flatMap(r=>r.issueShortlist?.issues||[]).filter(i=>i.title).map(i=>[i.url,i.title]));
 // Finished triage and research runs can be deleted; a launch only while no PR or kept work in Live depends on it.
 const canDelete=r=>r.status!=='running'&&(r.issueTask==='discover'||r.issueTask==='assess'||r.issueTask==='implement'&&!(r.savedWork&&!r.abandonedAt)&&!launchPRs(r,p).length);
 // A finished Research run can be run again on the same issues, one row at a time or every ticked row at once.
 const canRetry=r=>r.issueTask==='assess'&&r.status!=='running'&&r.issueUrls?.length,hold=issueBlocker(p.repo,'','assess')||issueLaunchBlock(p);
 const canRelaunch=r=>r.issueTask==='implement'&&r.status!=='running'&&r.issueUrls?.length&&!launchPRs(r,p).length&&!(r.savedWork&&!r.abandonedAt)&&(['failed','stopped','interrupted'].includes(r.status)||launchBlocked(r)&&launchNews.get(r.id)?.data?.comments>0);
 loadLaunchNews(p,shown);
 const tickable=r=>canRetry(r)||canDelete(r),picked=shown.filter(r=>tickable(r)&&retryPicks.has(r.id)),retry=picked.filter(canRetry),drop=picked.filter(canDelete);
 const retryOff=hold?`disabled title="${esc(hold)}"`:'',allOn=shown.filter(tickable);
 const bulk=picked.length?`<div class="run-bulk" role="toolbar" aria-label="Selected runs"><span>${plural(picked.length,'run')} selected</span>${retry.length?`<button class="button small" data-do="retryResearch" data-ids="${esc(retry.map(r=>r.id).join(' '))}" ${retryOff}>${icon('refresh')}Retry research on ${plural(new Set(retry.flatMap(r=>r.issueUrls)).size,'issue')}</button>`:''}${drop.length?`<button class="button ghost small delete-runs" data-do="deleteTriage" data-ids="${esc(drop.map(r=>r.id).join(' '))}">${icon('trash')}Delete ${plural(drop.length,'run')}</button>`:''}<button class="link-button" data-do="clearRetryPicks">Clear</button></div>`:'';
 const menu=(r,expanded)=>{const items=[`<button type="button" role="menuitem" data-do="toggleIssueRun" data-id="${esc(r.id)}" aria-expanded="${expanded}">${icon(expanded?'up':'down')}${expanded?'Hide report and log':'Report and log'}</button>`];
  if(canRetry(r))items.push(`<button type="button" role="menuitem" data-do="retryResearch" data-ids="${esc(r.id)}" ${retryOff}>${icon('refresh')}Retry research</button>`);
  if(canRelaunch(r)&&canResumeLaunch(r))items.push(`<button type="button" role="menuitem" data-do="resumeLaunch" data-id="${esc(r.id)}" ${retryOff}>${icon('play')}Resume launch</button>`);
  if(canRelaunch(r))items.push(`<button type="button" role="menuitem" data-do="retryLaunch" data-id="${esc(r.id)}" ${retryOff}>${icon('rocket')}Restart launch</button>`);
  if(r.status==='running')items.push(`<button type="button" role="menuitem" class="danger" data-command-stop="${esc(r.id)}">${icon('stop')}Stop</button>`);
  if(canDelete(r))items.push(`<button type="button" role="menuitem" class="danger" data-do="deleteTriage" data-ids="${esc(r.id)}">${icon('trash')}Delete</button>`);
  if(!items.length)return '';
  return `<details class="row-menu" data-key="rmenu-${esc(r.id)}" ${isOpen('rmenu-'+r.id)?'open':''}><summary class="icon-button small" aria-label="Actions" title="Actions">${icon('more')}</summary><div class="row-menu-pop" role="menu">${items.join('')}</div></details>`;};
 // An issue line: what it is, its checks, where it stands and its one next step. The reasoning opens on request.
 const line=(r,u,s)=>{const n=u.split('/').pop(),i=(r.issueShortlist?.issues||[]).find(x=>x.url===u),title=titles.get(u)||`Issue #${n}`,k=`lrow-${r.id}-${n}`,open=isOpen(k),more=Boolean(i&&(i.reason||i.brief||i.gates||i.prior?.length));
  const chip=s.running?`<span class="run-status-running" role="status"><i aria-hidden="true"></i>${esc(s.label)}</span>`:s.href?`<a href="${esc(s.href)}" target="_blank" rel="noopener noreferrer">${badge(s.label,s.tone)}</a>`:badge(s.label,s.tone);
  const detail=open&&more?`<div class="li-more">${i.reason?`<p>${esc(i.reason)}</p>`:''}${i.brief?.explain?`<p>${esc(i.brief.explain)}</p>`:''}${i.brief?.checklist?.length?`<h5>Checklist</h5><ol>${i.brief.checklist.map(c=>`<li>${esc(c)}</li>`).join('')}</ol>`:''}${i.brief?.questions?.length?`<h5>Needs a maintainer decision</h5><ul>${i.brief.questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ul>`:''}${i.gates?`<h5>Checks</h5>${gateChecks(i,p.repo)}`:''}${i.prior?.length?`<h5>Earlier PRs</h5><ul>${i.prior.map(x=>`<li>#${esc(x.number)} ${esc(x.state)}: ${esc(x.fixed||'')}</li>`).join('')}</ul>`:''}</div>`:'';
  return `<li class="li-line${s.cat==='you'?' needs-you':''}${detail?' open':''}"><div class="li-issue"><span class="li-ref"><a class="li-num" href="${esc(u)}" target="_blank" rel="noopener noreferrer">#${esc(n)}</a>${qaTag(p.repo,n)}</span><span class="li-title" title="${esc(title)}">${esc(title)}</span></div><div class="li-checks">${gateSum(i)}</div><div class="li-state">${chip}${s.note?`<p class="li-note" title="${esc(s.note)}">${esc(s.note)}</p>`:''}</div><div class="li-act">${s.action||''}${more?`<button type="button" class="icon-button small li-toggle" data-do="toggleDetails" data-key="${esc(k)}" aria-expanded="${open}" aria-label="${open?'Hide':'Show'} details for #${esc(n)}" title="${open?'Hide details':'Details'}">${icon(open?'up':'down')}</button>`:''}</div>${detail}</li>`;};
 const group=r=>{const urls=r.issueUrls||[],lines=urls.map(u=>issueLine(r,u,p)),c=k=>lines.filter(l=>l.cat===k).length,expanded=expandedIssueRuns.has(r.id),on=tickable(r)&&retryPicks.has(r.id),news=launchNews.get(r.id)?.data,ended=r.status==='failed'?['Failed','red']:['stopped','interrupted'].includes(r.status)?['Stopped','muted']:['Blocked','amber'];
  const overall=r.status==='running'?`<span class="run-status-running" role="status"><i aria-hidden="true"></i>${r.issueTask==='assess'?'Researching':'Working'}</span>`:c('you')?badge(`${c('you')} ${c('you')===1?'needs':'need'} you`,'blue'):c('done')===lines.length?badge('Done','green'):c('blocked')===lines.length?badge(...ended):badge(`${c('done')} done · ${c('blocked')} blocked`,'muted');
  const agent=[AGENT_NAMES[r.agent]||r.agent,r.agentModel].filter(Boolean).join(' · ');
  const fresh=news?.comments?`<p class="lg-news">${icon('message')}${plural(news.comments,'new comment')} from ${news.by.map(l=>'@'+esc(l)).join(', ')} since. Worth a retry.</p>`:'';
  return `<article class="launch-group${on?' selected':''}"><header class="lg-head"><span class="lg-tick">${tickable(r)?`<input type="checkbox" data-change="pickRetry" value="${esc(r.id)}" aria-label="Select this run" ${on?'checked':''}>`:''}</span><span class="run-step step-${esc(r.issueTask)}">${r.issueTask==='assess'?'Research':r.userCommitMessage?'Commit':'Launch'}</span><span class="lg-meta"><time datetime="${esc(r.startedAt||'')}">${esc(exactTime(r.startedAt))}</time>${agent?`<span>${esc(agent)}</span>`:''}<span>${plural(urls.length,'issue')}</span></span>${overall}<span class="toolbar-spacer"></span>${canRelaunch(r)&&!hold?`<div class="run-recover">${launchRecovery(r.id,canResumeLaunch(r),'button small')}</div>`:''}${menu(r,expanded)}</header>${fresh}<ol class="lg-lines">${urls.map((u,j)=>line(r,u,lines[j])).join('')}</ol>${expanded?`<div class="issue-run-detail lg-detail" id="issue-run-${esc(r.id)}">${issueRunDetails(r,p)}</div>`:''}</article>`;};
 return `<section class="panel launch-board"><header class="panel-head"><h3>Research and launches</h3><span class="count">${runs.length}</span>${allOn.length?`<label class="lb-all"><input type="checkbox" data-change="pickRetryAll" data-ids="${esc(allOn.map(r=>r.id).join(' '))}" ${picked.length&&picked.length===allOn.length?'checked':''}><span>Select all</span></label>`:''}${bulk?`<span class="toolbar-spacer"></span>${bulk}`:''}</header><div class="launch-groups">${shown.map(group).join('')}</div>${older||showOlder?`<footer class="issue-run-older"><button class="link-button" data-do="toggleOlderIssueRuns" data-key="${esc(key)}" aria-expanded="${showOlder}">${showOlder?'Show fewer':`Show ${plural(older,'older launch')}`} ${icon(showOlder?'up':'down')}</button></footer>`:''}</section>`;
}
/* Where a researched issue stands after the brief: its PR once one exists, otherwise its latest Launch. The row shows the
   badge only; the next step comes from the issue journey's action bar. */
function issueLaunchState(i,plan,p){
 const pr=state.prs.find(x=>x.repo.toLowerCase()===p.repo.toLowerCase()&&linkedIssues(x).some(c=>Number(c.number)===Number(i.number)));
 if(pr)return {badge:`<a href="${esc(pr.url)}" target="_blank" rel="noopener noreferrer">${badge(landed(pr)?'Merged':pr.state==='OPEN'?`PR #${pr.number} open`:'PR closed',pr.state==='CLOSED'&&!landed(pr)?'muted':'green')}</a>`};
 const run=state.runs.filter(r=>r.issueTask==='implement'&&r.issueUrls?.includes(i.url)).sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt)))[0];
 const blocked=i.status==='blocked'?'Research found a blocker. Resolve it on GitHub, then research again.':'';
 if(!run)return {badge:blocked?'':badge('Your turn','amber'),note:blocked};
 if(run.status==='running')return {badge:'<span class="run-status-running" role="status"><i aria-hidden="true"></i>Launching</span>'};
 if(run.savedWork&&!run.abandonedAt)return {badge:badge('Succeeded · in Live','green')};
 const result=(run.issueShortlist?.issues||[]).find(x=>x.url===i.url);
 return {badge:badge(run.status==='completed'?'Launch blocked':'Launch failed','amber'),note:result?.reason||run.error||blocked};
}
// Same counts as the triage journey: this run's shortlisted and ruled-out issues; ready ones carried from earlier triage apart.
function issueGroups(issues){
 const own=issues.filter(i=>!i.carried),handed=own.filter(i=>i.status!=='blocked').sort((a,b)=>Number(b.status==='ready')-Number(a.status==='ready'));
 return [['Shortlisted',handed],['Ruled out',own.filter(i=>i.status==='blocked')],['Ready from earlier triage',issues.filter(i=>i.carried)]].filter(([,l])=>l.length);
}
// A ruled-out issue is named by the first gate it failed, in the skill's order; older runs fall back to the reason text.
const failedGate=(i,repo)=>{const g=i.gates&&TRIAGE_GATES.find(([k])=>i.gates[k]==='fail');return !g?'':g[0]==='fits'&&!i.gates.upstream?legacyFits(i,repo):g[0]==='upstream'?dependencyLabel(i.reason,repo)||g[3]:g[0]==='ownership'&&i.who?.length?claimedBy(i):g[3];};
const claimedBy=i=>`Claimed by ${i.who.map(l=>'@'+l).join(', ')}`;
// Runs before the upstream gate asked one combined gate 6 (guide and PR limit) and used it for upstream blockers too; the
// agent's own reason says which. The PR limit is about the contributor, never the issue.
const legacyFits=(i,repo)=>/\bupstream\b|support first|depends? on|blocked by #\d+|awaits? [^.]*support|until \w+ (?:supports|can)/i.test(i.reason||'')?dependencyLabel(i.reason,repo)||'External dependency':'Outside the guide';
// The triage gates for one issue, each said as what is true of it: green for what is good, red for the problem, and a
// question when triage could not tell. Failures first. Older triage runs did not record them.
function gateChecks(i,repo){
 if(!i.gates)return '<span class="muted gate-none">Not recorded</span>';
 const order={fail:0,unsure:1,pass:2},mark={pass:['✓','green'],fail:['✗','red'],unsure:['?','amber']};
 return `<ul class="gate-list">${TRIAGE_GATES.filter(([k])=>i.gates[k]).sort((a,b)=>order[i.gates[a[0]]]-order[i.gates[b[0]]]).map(([k,gate,yes,no])=>{const r=i.gates[k],[m,tone]=mark[r],legacy=k==='fits'&&!i.gates.upstream,miss=legacy?legacyFits(i,repo):k==='upstream'?dependencyLabel(i.reason,repo)||no:k==='ownership'&&i.who?.length?claimedBy(i):no,text=r==='pass'?yes:r==='fail'?miss:`${miss}?`;return `<li class="gate tone-${tone}" title="${esc(`${gate}: ${r==='pass'?'passed':r==='fail'?'failed':'unsure'}`)}"><b aria-hidden="true">${m}</b>${esc(text)}</li>`;}).join('')}</ul>`;
}
// Where an issue went after triage handed it on, in the words the user acts on.
function issueStage(p,url){
 const r=issueWork(p,url)[0];if(!r)return ['Handed on','muted'];
 if(r.status==='running')return [r.issueTask==='implement'?'Launching':'Researching','purple'];
 if(r.issueTask==='implement')return ['Launched','purple'];
 const v=(r.issueShortlist?.issues||[]).find(i=>i.url===url);
 return v?.status==='ready'?['Researched · good to launch','green']:v?.status==='blocked'?[`Researched · ${failedGate(v,p.repo)||triageReasonLabel(v.reason)}`,'muted']:['Researched','muted'];
}
function issueRunDetails(run,p){
 const running=run.status==='running',out=run.output||'',live=running&&run.issueTask==='discover'&&!run.issueShortlist;
 const own=run.issueShortlist?.issues||(live?[...liveIssues(out,p.repo),...skippedEntries(run.issuePool?.skipped,p.repo)]:[]),ownUrls=new Set(own.map(i=>i.url));
 const chain=new Set(run.triageChain||[]),carried=state.runs.filter(r=>chain.has(r.id)).flatMap(r=>r.issueShortlist?.issues||[]).filter(i=>i.status==='ready'&&!ownUrls.has(i.url)&&ownUrls.add(i.url)).map(i=>({...i,carried:true}));
 const issues=[...carried,...own].sort((a,b)=>Number(b.status==='ready')-Number(a.status==='ready'));
 const discover=run.issueTask==='discover',gated=discover||run.issueTask==='assess';
 // A triage table uses the journey's words: shortlisted, either ready or to research first, or ruled out and why.
 const STATUS=discover?{ready:['Ready to start','green'],'needs-assessment':['To research','amber']}:{ready:['Available','green'],blocked:['Blocked','amber']};
 const launchRun=run.issueTask==='implement',research=launchRun||run.issueTask==='assess'&&run.status==='completed';
 const bare=s=>String(s).replace(/^\s*(?:\d+[.)]|[-*•])\s+/,'');
 // One row per issue: what it is, where it stands and the one next step; the reasoning opens on request.
 const row=i=>{const handed=discover&&i.status!=='blocked'&&handedOff(p,i.url),linked=handed&&issuePR(i.url,p.repo),[label,tone]=handed?(linked?[`PR #${linked.number} · ${linked.state==='MERGED'?'merged':'in Live'}`,'green']:issueStage(p,i.url)):i.carried?['Available · earlier triage','green']:discover&&i.status==='blocked'?[`Ruled out · ${failedGate(i,p.repo)||triageReasonLabel(i.reason)}`,'muted']:STATUS[i.status]||['Needs assessment','muted'];
  const key=`irow-${run.id}-${i.number}`,open=isOpen(key),launch=launchRun||research&&i.brief?issueLaunchState(i,run,p):null;
  const more=open?`<tr class="issue-row-more"><td colspan="${gated?6:5}"><div class="issue-more">${i.reason?`<p class="muted">${esc(i.reason)}</p>`:''}${launch?.note?`<p class="hint">${icon('alert')}${esc(launch.note)}</p>`:''}${i.brief?.explain?`<p>${esc(i.brief.explain)}</p>`:''}${i.brief?.checklist?.length?`<h5>Checklist</h5><ol>${i.brief.checklist.map(c=>`<li>${esc(bare(c))}</li>`).join('')}</ol>`:''}${i.brief?.questions?.length?`<h5>Needs a maintainer decision</h5><ul>${i.brief.questions.map(q=>`<li>${esc(bare(q))}</li>`).join('')}</ul>`:''}</div></td></tr>`:'';
  return `<tr class="${i.status==='ready'?'is-ready':'is-unavailable'} issue-row"><td class="issue-tick">${gemDot(i.status==='ready'?'green':'muted')}</td><td class="issue-num"><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">#${esc(i.number)}</a></td><td class="issue-name">${esc(i.title)}${i.lane?` ${badge(i.lane,/blocker/i.test(i.lane)?'red':'amber')}`:''}</td>${gated?`<td class="issue-gates">${gateChecks(i,p.repo)}</td>`:''}<td>${launch?.badge||badge(label,tone)}</td><td class="issue-more-toggle"><button type="button" class="button ghost small details-button" data-do="toggleDetails" data-key="${esc(key)}" aria-expanded="${open}" aria-label="${open?'Hide':'Show'} details for #${esc(i.number)}" title="Why, brief and checklist">${open?'Hide':'Details'}</button></td></tr>${more}`;};
 const gaps=run.issueShortlist?.accessGaps||[];
 const access=gaps.length?`<div class="callout topaz issue-access" role="status">${icon('alert')}<div><strong>Access needed</strong><p>Triage kept going without ${gaps.length===1?'this source':'these sources'}, so ranking may be incomplete.</p><ul>${gaps.map(g=>`<li><strong>${esc(g.what||'A source')}</strong>${g.reason?` · ${esc(g.reason)}`:''}${g.fix?`<code>${esc(g.fix)}</code>`:''}</li>`).join('')}</ul></div></div>`:'';
 const read=run.issueShortlist?.sources||[],ranked=read.length?`<p class="issue-ranked hint">${icon("check")}Ranked by ${read.map(r=>esc(r.what+(r.read?` (${r.read})`:""))).join(", ")}</p>`:"";
 const halt=run.screenEnough?`<span class="muted">${run.screenEnough==='user'?'Stopping, keeping what it found…':`${TRIAGE_READY} ready: finishing up`}</span>`:`<button type="button" class="button ghost small" data-do="stopScreening" data-id="${esc(run.id)}" title="Stop screening and keep the issues checked so far">${icon('stop')}Stop screening</button>`;
 const summary=live?`<p class="issue-result-summary" role="status"><span class="spinner tiny" aria-hidden="true"></span> ${screeningLine(run.issuePool,own,issues,false)} ${halt}</p>`:run.issueTask==='discover'&&run.issueShortlist&&run.issuePool?`<p class="issue-result-summary">${screeningLine(run.issuePool,own,issues,true)}</p>`:'';
 const results=run.issueShortlist||live?`${access}${ranked}${summary}${issues.length?`<div class="table-scroll"><table class="data-table issue-result-table${gated?' has-gates':''}"><thead><tr><th><span class="sr-only">Select</span></th><th>Issue</th><th>Title</th>${gated?'<th>Checks</th>':''}<th>Status</th><th><span class="sr-only">Details</span></th></tr></thead><tbody>${discover?issueGroups(issues).map(([title,list])=>{const fold=title==='Ruled out',k=`igrp-${run.id}-ruled`,open=!fold||isOpen(k);return `<tr class="issue-group"><th colspan="6">${fold?`<button type="button" class="link-button issue-group-toggle" data-do="toggleDetails" data-key="${esc(k)}" aria-expanded="${open}">${icon(open?'down':'right')}${esc(title)} · ${list.length}</button>`:`${esc(title)} · ${list.length}`}</th></tr>${open?list.map(row).join(''):''}`;}).join(''):issues.map(row).join('')}</tbody></table></div>`:''}`:'';
 const said=out.split(/\n(?=\[WARPSPEED_STAGE:)/).filter(t=>/^\[WARPSPEED_STAGE:/.test(t)).map(t=>stripStage(t.replace(/\[WARPSPEED_ISSUE\][^\n]*\n?/g,''))).filter(Boolean);
 // The results lead; the agent report and log stay folded until asked for.
 const lastSaid=said.at(-1)||'';
 const report=running||!run.issueShortlist?`<details class="report issue-fold" data-key="irep-${esc(run.id)}" ${isOpen('irep-'+run.id)?'open':''}><summary>Agent report${lastSaid?` <span class="muted clamp-1">· ${esc(lastSaid.slice(0,120))}</span>`:''}</summary><section class="issue-report">${said.length?said.map(t=>`<p>${esc(t)}</p>`).join(''):`<p class="muted">${running?'Waiting for the agent’s first update…':'The agent did not write a report.'}</p>`}</section></details>`:'';
 const log=out||running?`<details class="report issue-agent-log" data-key="ilog-${esc(run.id)}" ${isOpen('ilog-'+run.id)?'open':''}><summary>Agent log</summary><pre class="issue-live-log">${esc(out||'Waiting for activity…')}</pre></details>`:'';
 const nothingStarted=run.issueShortlist?.issues?.length&&run.issueShortlist.issues.every(i=>i.status==='blocked')&&!run.savedWork;
 // Only a launch that ended without publishing can be resumed; once its PR is open, Live and Repair take it from there.
 const resume=run.issueTask==='implement'&&!run.abandonedAt&&run.status!=='running'&&!nothingStarted&&!launchPRs(run,p).length?`<div class="callout sapphire">${icon('rocket')}<div><strong>${run.savedWork?'Launched to Live':'Continue this contribution'}</strong><p>${run.savedWork?'Built and checked locally. Publishing continues in Live.':'Warp Speed can resume this work and publish a PR once the required checks pass.'}</p>${run.savedWork?`<button class="button ghost small" data-do="followLive" data-id="${esc(`issue:${run.issueUrls?.[0]||''}`)}">${icon('activity')}Follow in Live</button>`:`<button class="button primary small" data-do="issuePublish" data-id="${esc(run.id)}" ${issueLaunchBlock(p)||isBusy()?'disabled':''}>Publish PR</button>`}</div></div>`:'';
 return `${run.abandonedAt?'<p class="issue-result-summary">Contribution dropped. Saved local work is kept; no PR will be published.</p>':''}${resume}${run.error&&run.error!==run.issueShortlist?.summary?`<p class="error-text">${esc(run.error)}</p>`:''}${results}${report}${log}${run.diagnostics?`<details class="report" data-key="idiag-${esc(run.id)}" ${isOpen('idiag-'+run.id)?'open':''}><summary>Diagnostics</summary><pre class="log">${esc(run.diagnostics)}</pre></details>`:''}`;
}

/* Review: PR links pasted from chat */
function reviewRuns(p,runs=state.runs){return runs.filter(r=>r.kind==='review'&&runInProject(r,p));}
function reviewLinks(text,p){
 const urlPattern=/https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)\S*/g,raw=String(text||'');
 const found=[...raw.matchAll(urlPattern)].map(m=>({repo:`${m[1]}/${m[2]}`,number:Number(m[3]),url:`https://github.com/${m[1]}/${m[2]}/pull/${m[3]}`}));
 for(const m of raw.replace(urlPattern,' ').matchAll(/(?:^|[\s,])#?(\d{1,7})(?=$|[\s,])/g))found.push({repo:p.repo,number:Number(m[1]),url:`https://github.com/${p.repo}/pull/${Number(m[1])}`});
 const seen=new Set(),unique=found.filter(x=>!seen.has(x.url)&&seen.add(x.url));
 return {mine:unique.filter(x=>x.repo.toLowerCase()===p.repo.toLowerCase()),other:unique.filter(x=>x.repo.toLowerCase()!==p.repo.toLowerCase())};
}
function reviewDetected(p){
 const {mine,other}=reviewLinks(ui.reviewText,p);
 if(!mine.length&&!other.length)return '';
 return `<ul class="review-found">${mine.map(x=>`<li>${gemDot('green')}<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">#${x.number}</a></li>`).join('')}${other.map(x=>`<li class="muted">${gemDot('muted')}${esc(x.repo)}#${x.number} · not in this project</li>`).join('')}</ul>${mine.length>10?'<p class="error-text">Review up to 10 PRs at a time.</p>':''}`;
}
function reviewButton(p){const n=reviewLinks(ui.reviewText,p).mine.length;return `${icon('eye')}${n?`Review ${plural(n,'PR')}`:'Review PRs'}`;}
function refreshReviewForm(){const p=project(),box=document.getElementById('review-found'),btn=document.querySelector('[data-do="startReview"]');if(!p||!box||!btn)return;const n=reviewLinks(ui.reviewText,p).mine.length;box.innerHTML=reviewDetected(p);btn.innerHTML=reviewButton(p);btn.disabled=!n||n>10||Boolean(reviewBlocker());}
const RE_DID={'request-changes':'requested changes','approve':'approved','comment':'commented'};
const reReviewSince=i=>{const r=i.reReview;return `${r.posted?`You ${RE_DID[r.recommendation]||'reviewed'}${r.head?` on ${r.head.slice(0,7)}`:''} ${relative(r.at)}`:`Your last review${r.head?` of ${r.head.slice(0,7)}`:''} was drafted ${relative(r.at)} but not posted`}. Re-requested ${relative(i.requestedAt)}.`;};
// Review requests arrive on their own now, so pasting a link is the exception: hidden until asked for, then remembered.
const reviewLinkOpen=()=>{try{return localStorage.getItem('warpspeed-review-link')==='open';}catch{return false;}};
const reReviewBadge=i=>i.reReview?` <span class="re-review-tag" title="${esc(reReviewSince(i))}">${icon('refresh')}Re-review</span>`:'';
function reviewWorkspace(p){
 const runs=reviewRuns(p),n=reviewLinks(ui.reviewText,p).mine.length,busy=reviewBlocker(),asked=reviewRequestsFor(p),synced=state.reviewRequests?.at;
 const linkOpen=reviewLinkOpen()||Boolean(ui.reviewText?.trim());
 const covering=url=>runs.find(r=>(r.reviewUrls||[]).includes(url));
 const row=i=>{const r=covering(i.url),running=r?.status==='running';
  const by=i.requestedBy?`<span title="${esc(`Requested ${i.requestedAt?relative(i.requestedAt):''}${i.team?` through ${i.team}`:''}`)}">@${esc(i.requestedBy)}</span>${i.team?`<small class="review-via">via ${esc(i.team)}</small>`:''}`:`<span class="muted">${i.direct?'You':'Your team'}</span>`;
  const reviewed=r&&!running&&reviewOf(r,i.url)?.head,stale=reviewed&&reviewStale(i.url,reviewed);
  const updated=stale?`<span class="review-pushed" title="${esc(staleText(stale,reviewed))}">${icon('commit')}${stale.by?`@${esc(stale.by)} pushed`:'New commits'}<small>${esc(relative(stale.at||i.updatedAt))}</small></span>`
   :`<span title="Last activity on GitHub: a push, comment, label or CI result">${esc(relative(i.updatedAt))}</span>`;
  const why=busy?.long||'';
  return `<tr><td><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">#${i.number}</a></td><td>${esc(i.title)}${i.isDraft?' '+badge('Draft','muted'):''}${reReviewBadge(i)}</td><td>@${esc(i.author)}</td><td>${by}</td><td>${updated}</td><td class="issue-run-actions">${running?'<span class="run-status-running" role="status"><i aria-hidden="true"></i>Reviewing</span>':`<span class="review-act" ${why?`title="${esc(why)}"`:''}><button class="button ${r&&!i.reReview&&!stale?'ghost':'primary'} compact" data-do="reviewRequested" data-url="${esc(i.url)}" ${why?'disabled':''}>${i.reReview?'Re-review':r?'Review again':'Review'}</button>${why?`<small class="review-act-why">${esc(busy.short)}</small>`:''}</span>`}</td></tr>`;};
 return `<div class="review-top ${linkOpen?'':'solo'}"><section class="panel review-inbox">
  <header class="panel-head"><h3>Review requests</h3><span class="count">${asked.length}</span>${linkOpen?'':`<button type="button" class="button ghost compact review-link-open" data-do="toggleReviewLink" aria-expanded="false" title="Review any PR in ${esc(p.repo)} by pasting its link">${icon('link')}Review by link</button>`}</header>
  ${asked.length?`<div class="table-scroll"><table class="data-table"><thead><tr><th>PR</th><th>Title</th><th>Author</th><th>Requested by</th><th>Updated</th><th>Action</th></tr></thead><tbody>${asked.map(row).join('')}</tbody></table></div>`:`<p class="hint">${icon('check')}${synced?`No open ${esc(p.name)} PR is asking for your review. Checked ${esc(relative(synced))}.`:'Checking GitHub for review requests.'}</p>`}
  <div class="review-body">
   <div class="review-mode">${segmented('reviewMode',[['autopilot','Autopilot'],['copilot','Copilot'],['off','Off']],reviewMode(p))}<p class="hint">${esc(REVIEW_MODE_TEXT[reviewMode(p)])} It never merges and never approves your own PRs.</p></div>
   ${busy?`<p class="hint">${icon('clock')}${esc(busy.long)}</p>`:''}
  </div>
 </section>
 ${linkOpen?`<aside class="panel review-input">
  <header class="panel-head"><h3>Review by link</h3><button type="button" class="icon-button review-link-close" data-do="toggleReviewLink" aria-expanded="true" aria-label="Hide Review by link" title="Hide">${icon('x')}</button></header>
  <div class="review-body">
   <label for="review-text">PR link</label>
   <textarea id="review-text" data-input="reviewText" rows="2" placeholder="https://github.com/${esc(p.repo)}/pull/123 or 123">${esc(ui.reviewText||'')}</textarea>
   <div id="review-found">${reviewDetected(p)}</div>
   <div class="issue-actions"><button class="button primary" data-do="startReview" ${!n||n>10||busy?'disabled':''}>${reviewButton(p)}</button></div>
  </div>
 </aside>`:''}</div>
 ${reviewRunHistory(runs,p)}`;
}
const reviewEdits=new Map();
const REVIEW_REC={approve:['Approve','green'],comment:['Don’t approve yet','amber'],'request-changes':['Request changes','red']};
// The verdict in words a reviewer acts on: approve, hold off and comment, or ask for changes.
const verdictWord=x=>reviewRec(x)==='approve'?'Approve':x?.held?'Approval held':reviewRec(x)==='request-changes'?'Request changes':'Don’t approve yet';
const reviewRec=x=>x.recommendation||(['approved','ready-not-posted'].includes(x.verdict)?'approve':x.verdict==='changes-requested'?'request-changes':'comment');
const REVIEW_ROWS_SHOWN=8;
// One row per reviewed PR, newest first; a run that covered several PRs contributes one row each and shares its log.
function reviewRows(runs){
 return runs.flatMap(run=>(run.reviewUrls||[]).map(url=>{const number=Number(url.split('/').pop());
  return {run,url,number,result:run.reviewResults?.reviews?.find(x=>Number(x.number)===number)||null};}));
}
function reviewDecision(r){
 if(r.run.status==='running')return '<span class="run-status-running" role="status"><i aria-hidden="true"></i>Reviewing</span>';
 if(r.run.status!=='completed')return badge(r.run.status==='stopped'?'Stopped':'Failed','muted');
 if(!r.result)return badge('No result','muted');
 const [label,tone]=REVIEW_REC[reviewRec(r.result)]||REVIEW_REC.comment;
 const p=r.result.posted,as=p&&{APPROVE:'Posted: approved',REQUEST_CHANGES:'Posted: changes requested',COMMENT:'Posted: comment'}[p.event];
 return `${badge(label,tone)}${p?`<small class="review-posted-tag" ${p.verified===false?`title="GitHub recorded ${esc(p.state||'unknown')}"`:''}>${as||'Posted'}${p.verified===false?' (check)':''}</small>`:''}`;
}
/* Skills the run opened, read from the command line of each recorded agent command (never from file contents, which
   name skills they do not load), plus any the agent reported for this PR. */
function runSkills(run){
 const seen=new Set();
 // Entries trimmed before the first line was kept start mid-output, so their "first line" may quote other repos' skills.
 const cut=s=>s.cut||String(s.text).length>=12000&&String(s.text).split('\n',2)[1]!=='…';
 for(const s of run.progress||[])if(s.kind==='command'&&!cut(s))for(const m of String(s.text).split('\n')[0].matchAll(/skills\/([\w.-]+)\/[\w.-]+(?:\/[\w.-]+)*\.(?:md|sh|js|ts|py|json)\b/g))if(m[1]!=='_shared')seen.add(m[1]);
 return seen;
}
// The first line of every command the run recorded, or null when it recorded none. The harness shows only what these opened.
function runReads(run){
 const lines=(run.progress||[]).filter(s=>s.kind==='command').map(s=>String(s.text).split('\n')[0]);
 return lines.length?lines.join('\n'):null;
}
/* ── Review journey: the Live constellation for one PR review, built from what the run recorded ── */
const RJ=[['inbox','Requested','asked'],['github','Checkout','head'],['shield','PR gates','CI to E2E, same head'],['file','Code review','diff'],['terminal','Reproduce & verify','proof, tests'],['eye','Agent Decision','verdict'],['user','Human in Loop','read and post'],['message','Outcome','on GitHub']];
const RJ_GATES=2,RJ_CODE=3,RJ_DECISION=5,RJ_YOU=6;
const RJ_LAST=RJ.length-1,RJ_STEP=100/RJ_LAST,RJ_BEAT=1900,RJ_CHECKS=4;
// A journey's stations and its checks-island station (-1 for none); the review journey is the default.
const RJ_REVIEW={kind:'review',stations:RJ,checks:RJ_CHECKS};
const rjCfg=key=>rjRegistry.get(key)?.cfg||RJ_REVIEW,rjLast=key=>rjCfg(key).stations.length-1;
const RJ_CHECKOUT=/\bgit (clone|checkout|fetch|worktree)\b|\bgh pr (checkout|diff)\b/;
// The agent's progress note as one short line: its first sentence, without "I'm", cut at a word near max.
function rjBrief(text,max=80){
 let s=String(text||'').split(/(?<=[.!?])\s/)[0].replace(/^I[’']m\s+(\w)/,(_,c)=>c.toUpperCase()).replace(/^I\s+(\w)/,(_,c)=>c.toUpperCase());
 if(s.length>max){s=s.slice(0,max);s=`${s.slice(0,Math.max(s.lastIndexOf(' '),max*.6)).replace(/[\s,;:]+$/,'')}…`;}
 return s;
}
/* Frames are [station, title, detail, station label, tone, link, full detail]. A station the agent never touched before its furthest one
   stays dark; a running review ends on the station it is working toward, a broken one on the station where it stopped. */
// The PR's head now, from the review request sync or tracked PRs; set only when it moved past the reviewed commit.
function reviewStale(url,reviewed){
 const i=(state.reviewRequests?.items||[]).find(x=>x.url===url),pr=state.prs.find(x=>x.url===url);
 const now=i?.head?.oid||pr?.headRefOid;
 if(!now||!reviewed||now.startsWith(reviewed))return null;
 return {now,by:i?.head?.by||'',at:i?.head?.at||''};
}
const reviewOf=(run,url)=>run?.reviewResults?.reviews?.find(x=>x.url===url||run.reviewUrls?.find(u=>u.endsWith(`/${x.number}`))===url);
const staleText=(s,reviewed)=>`${s.by?`@${s.by} pushed`:'New commits:'} ${s.now.slice(0,7)}${s.at?` ${relative(s.at)}`:''}, after the review of ${String(reviewed).slice(0,7)}.`;
/* A reviewed PR's gates as GitHub reports them, in the lanes Live uses for the project, each tagged with whether the
   review agent confirmed it. Loaded once per PR when its journey is shown; null until then. */
const peerGates=new Map();
function loadPeerGates(url){
 if(!/\/pull\/\d+$/.test(url||'')||peerGates.has(url))return;
 peerGates.set(url,{loading:true});
 api(`/api/reviews/gates?url=${encodeURIComponent(url)}`).then(({pr})=>{peerGates.set(url,{pr});render();refreshModal();},e=>{peerGates.set(url,{failed:e.message});});
}
const AGENT_SAYS={pass:'confirmed green',fail:'reported failing',skip:'not applicable'};
const POSTED_AS={APPROVE:'approved',COMMENT:'commented',REQUEST_CHANGES:'requested changes'};
const REVIEW_EVENT={
 APPROVE:{button:'Approve',title:'Approve',does:'approves',tone:'success',icon:'check',done:'Approved on GitHub.'},
 REQUEST_CHANGES:{button:'Request changes',title:'Request changes on',does:'requests changes on',tone:'danger',icon:'alert',done:'Changes requested on GitHub.'},
 COMMENT:{button:'Post comment',title:'Comment on',does:'comments on',after:', without approving or requesting changes',tone:'primary',icon:'message',done:'Comment posted on GitHub.'},
};
// Every review round of a PR, oldest first, for following its findings; the round shown is the last one counted.
function prRounds(url,upto){
 const rounds=reviewRows(state.runs.filter(r=>r.kind==='review'&&r.status==='completed')).filter(r=>r.url===url&&r.result).sort((a,b)=>String(a.run.startedAt).localeCompare(String(b.run.startedAt))).map(r=>r.result);
 const at=rounds.indexOf(upto);return at<0?rounds:rounds.slice(0,at+1);
}
/* The PR journey's stations as one lane each, read from GitHub and never triggered: CI, Images, the PR Advisor,
   CodeRabbit and E2E, each rolled up from the lanes its PR journey island draws, then whether GitHub's head is still the
   commit the review read. A station the project does not use has no lane. */
const rjStationLanes=()=>[[JS.ci,l=>!/advisor/i.test(l.name||''),/^ci$|\bci\b/i],[JS.images,null,/^build|image/i],[JS.review,l=>/advisor/i.test(l.name||''),/advisor/i],[JS.rabbit,null,/coderabbit/i],[JS.e2e,null,/e2e/i]];
// Many lanes as one: red if any failed, then running, then to look at, else green; a lane with nothing to show is skipped.
function rollLane(id,label,ic,lanes,none){
 const shown=lanes.filter(l=>l.state!=='skip'),n=k=>shown.filter(l=>l.state===k).length;
 const state=!shown.length?'skip':n('fail')?'fail':n('run')?'run':n('warn')?'warn':'pass';
 // The count matches the station's own "n/m passed", with what is not green named after it.
 const rest=[n('fail')&&`${n('fail')} failed`,n('run')&&`${n('run')} running`,n('warn')&&`${n('warn')} to look at`].filter(Boolean).join(', ');
 const word=!shown.length?none.word:`${n('pass')} of ${shown.length} passed${rest?`, ${rest}`:''}`;
 const reason=shown.map(l=>`${l.label||l.name}: ${l.word||{pass:'passed',fail:'failed',run:'running',warn:'to look at'}[l.state]||l.state}`).join('\n')||none.reason;
 return plainLane(id,label,ic,state,word,reason);
}
function stationLane(at,lanes){
 const [ic,label]=JOURNEY_STATIONS[at];
 return rollLane(`rj-station:${at}`,label,ic,lanes,{word:'nothing on this head',reason:`GitHub reports nothing for ${label} on this head.`});
}
/* What the decision rests on: the gates, the proof and the review areas, each rolled up from its station, then the
   maintainer's question, "would you merge it?", whose no holds an approval and whose yes lifts nothing. */
function rjDecisionLanes(r,github,said){
 const x=r.result;if(!x)return [];
 const m=x.maintainer;
 // Each lane opens a window with its answer and why; the window lists the other lanes the decision rests on.
 const lanes=[rollLane('decision:gates','Gates','shield',github?github.lanes:said,{word:'not read',reason:'Neither GitHub nor the review reported the gates.'}),
  rollLane('decision:proof','Proof','terminal',rjProofSteps(x),{word:'not reported',reason:'The review reported no proof.'}),
  rollLane('decision:areas','Areas','file',rjAreas(x),{word:'not judged',reason:'The review gave no verdict per area.'}),
  m?plainLane('decision:maintainer','Would a maintainer merge it','user',m.merge==='yes'?'pass':'fail',m.merge==='yes'?'yes':'no',m.reason||(m.merge==='yes'?'The review would merge it.':'The review would not merge it.'))
   :plainLane('decision:maintainer','Would a maintainer merge it','user','skip','not asked','This review ran before reviews answered the maintainer question.')];
 const detail={num:r.number,head:x.head||'',at:r.run.startedAt,verdict:verdictWord(x),lanes};
 return lanes.map(l=>Object.assign(l,{detail}));
}
function rjGithubGates(r,agent){
 const pr=peerGates.get(r.url)?.pr;if(!pr)return null;
 const pick=re=>agent.find(g=>re.test(g.name)),said=re=>{const g=pick(re);return g?AGENT_SAYS[g.state]||g.word:'not reported';};
 const islands=prIslands(pr),unused=stationsUnused(projectOf(pr));
 const lanes=rjStationLanes().filter(([at])=>!unused.has(at)).map(([at,keep,own])=>({...stationLane(at,(islands[at]||[]).filter(l=>!keep||keep(l))),agent:said(own)}));
 const head=r.result?.head,now=pr.headRefOid||'',moved=head&&now&&!now.startsWith(head.slice(0,7))?now.slice(0,7):null;
 lanes.push({...plainLane('rj-station:head','Same head',head?'commit':'github',moved?'warn':head?'pass':'run',moved?`moved to ${moved}`:head?head.slice(0,7):`reviewing ${now.slice(0,7)}`,
  moved?`The review read ${head.slice(0,7)}; GitHub's head is now ${moved}, so these lanes are for a newer commit than the one reviewed.`:head?`GitHub's head is ${head.slice(0,7)}, the commit the review read.`:`The review is reading ${now.slice(0,7)||'the PR head'}.`),agent:null});
 return {lanes,moved};
}
function rjFrames(r,requester,github=null,loading=false){
 const run=r.run,x=r.result,n=r.number,cmds=(run.progress||[]).filter(s=>s.kind==='command').map(s=>String(s.text).split('\n')[0]);
 const skills=[...new Set([...runSkills(run),...(x?.skills||[])])],checks=rjChecks(run,x),scripts=checks.map(c=>c.name);
 const head=x?.head?.slice(0,7),rec=x?reviewRec(x):'',approved=rec==='approve';
 const posted=Boolean(x?.posted),tone=approved?'emerald':'ruby';
 const f=[[0,requester?`@${requester} asked you to review #${n}`:`Review of #${n} started`,`${exactTime(run.startedAt)}${run.autoReview?` · ${run.autoReview==='autopilot'?'Autopilot':'Copilot'}`:''}`,requester?`@${requester}`:'you']];
 if(cmds.some(c=>RJ_CHECKOUT.test(c))){
  // While the review runs there is no result yet: the commit comes from this PR's checkout command, then GitHub's head.
  const mine=(run.progress||[]).filter(s=>s.kind==='command'&&new RegExp(`pull/${n}/head|pr\\s+checkout\\s+${n}\\b`).test(String(s.text))).map(s=>String(s.text));
  const sha=head||mine.map(t=>t.match(/HEAD is now at ([0-9a-f]{7,40})\b/)?.[1]||t.match(/checkout\s+(?:--detach\s+)?([0-9a-f]{7,40})\b/)?.[1]).find(Boolean)?.slice(0,7)||peerGates.get(r.url)?.pr?.headRefOid?.slice(0,7);
  f.push([1,sha?`Checked out commit ${sha}`:`Checked out #${n}`,'In a scratch clone, never your checkout',sha||`#${n}`]);
 }
 const gates=rjGates(run,x),green=gates.filter(g=>g.state==='pass').length,red=gates.filter(g=>g.state==='fail'),open=gates.filter(g=>g.state==='warn');
 if(github){
  const L=github.lanes,shown=L.filter(l=>l.state!=='skip'),ok=shown.filter(l=>l.state==='pass').length,bad=shown.filter(l=>l.state==='fail'),judged=shown.filter(l=>l.agent),confirmed=judged.filter(l=>l.agent==='confirmed green').length;
  const title=bad.length?`${nameList(bad.map(l=>l.label||l.name))} ${bad.length===1?'is':'are'} not green on GitHub`:`${ok} of ${plural(shown.length,'check')} green on GitHub`;
  const detail=[github.moved?`GitHub now shows head ${github.moved}, newer than the reviewed ${head}; these lanes are for the newer head`:'',`The review confirmed ${confirmed} of ${judged.length}`,...shown.map(l=>`${l.label||l.name}: ${l.state==='pass'?'green':l.word||l.state}${l.agent?` (review: ${l.agent})`:''}`)].filter(Boolean).join(' · ');
  f.push([RJ_GATES,title,detail,`${ok}/${shown.length} green`,bad.length?'ruby':github.moved||ok<shown.length||confirmed<judged.length?'topaz':null]);
 }else if(loading){
  f.push([RJ_GATES,'Reading the PR gates on GitHub','The gates GitHub reports now, compared with what the review confirmed','checking']);
 }else if(x||gates.some(g=>g.word!=='not checked')){
  const title=red.length?`${nameList(red.map(g=>g.name))} ${red.length===1?'is':'are'} not green`:open.length?`${green} of ${plural(gates.filter(g=>g.state!=='skip').length,'PR gate')} confirmed green`:'Every PR gate is green on this head';
  f.push([RJ_GATES,title,gates.map(g=>`${g.name}: ${g.state==='pass'?'green':g.state==='fail'?'failing':g.word}`).join(' · '),`${green}/${gates.filter(g=>g.state!=='skip').length} green`,red.length?'ruby':open.length?'topaz':null]);
 }
 const code=rjCodeReview(run,x,{files:peerGates.get(r.url)?.pr?.files}),areas=rjAreas(x),judged=areas.filter(a=>a.word!=='not judged'),weak=areas.filter(a=>['warn','fail'].includes(a.state));
 if(code||judged.length){
  const n=code?.opened.length||0,files=code?.changed?`${n}/${code.changed} files`:n?plural(n,'file'):'';
  const found=code?.findings==null?'':code.findings?`${plural(code.findings,'new finding')}`:'no new findings';
  const earlier=code?.earlier?`${code.fixed}/${plural(code.earlier,'earlier finding')} fixed`:'';
  const title=code?.changed?`Read ${n} of ${plural(code.changed,'changed file')}${code.diff?' and the diff':''}`:n?`Read ${plural(n,'source file')}${code?.diff?' and the diff':''}`:code?.diff?'Read the diff':`Judged ${plural(judged.length,'area')}`;
  const named=(code?.opened||[]).slice(0,4).join(', ')+(n>4?` and ${n-4} more`:'');
  const verdicts=judged.length?`${judged.filter(a=>a.state==='pass').length} of ${plural(areas.length,'area')} pass${weak.length?`; ${weak.map(a=>`${a.name} ${a.word||a.state}`).join(', ')}`:''}`:'No verdict per area';
  f.push([RJ_CODE,title,[verdicts,found&&found[0].toUpperCase()+found.slice(1),earlier,named].filter(Boolean).join(' · '),files||`${judged.filter(a=>a.state==='pass').length}/${areas.length} areas`,code?.findings||areas.some(a=>a.state==='fail')?'ruby':weak.length||code?.changed&&code.opened.length<code.changed&&!code.diff?'topaz':null]);
 }
 const steps=rjProofSteps(x),lanes=[...steps,...checks],base=checks.filter(c=>c.word==='fails on base too');
 if(lanes.length){
  const weak=steps.filter(s=>s.state!=='pass'),said=s=>s.name.charAt(0).toLowerCase()+s.name.slice(1);
  const proven=!steps.length?'':weak.length?`Proof: ${weak.map(s=>`${said(s)}: ${s.word||s.state}`).join(', ')}`:`Proof: ${steps.map(said).join(', then ')}`;
  // Each lane counts once by what it showed: a reproduced defect, an inherited failure or a blocked step is never a pass.
  const tally=rjTally(lanes),bad=lanes.some(l=>l.state==='fail');
  f.push([RJ_CHECKS,steps.length&&!weak.length&&steps[0].id==='proof-reproduce'?'Reproduced on base, fixed on head':checks.length?`Ran ${plural(checks.length,'check')}${(()=>{const p=checks.filter(c=>c.state==='pass').length,b=checks.filter(c=>c.state==='fail').length;return `: ${p} passed${b?`, ${b} failed`:''}${checks.length-p-b?`, ${checks.length-p-b} not passed`:''}`;})()}`:proven||'Proof',[proven,checks.length&&plural(checks.length,'check'),base.length&&`${nameList(base.map(c=>c.name))} also ${base.length===1?'fails':'fail'} on the base commit with the same targets`].filter(Boolean).join(' · '),tally,bad?'ruby':weak.length||lanes.some(l=>l.state!=='pass')?'topaz':null]);
 }
 if(run.status==='completed'&&x){
  const cov=rjCoverage(x),missed=cov.filter(c=>!c.covered);
  const said=cov.length?missed.length?`Comment covers ${cov.length-missed.length} of ${plural(cov.length,'concern')}; not in it: ${nameList(missed.map(c=>c.name))}.`:`Comment covers all ${plural(cov.length,'concern')} from earlier stations.`:'';
  const o=outcomes(x),code=approved?'approved':x.recommendation==='request-changes'?'changes needed':'not approved';
  const merge=o.merge?.word,mergeText=o.merge?`Merge: ${merge}${x.merge.detail?` (${x.merge.detail.replace(/\.$/,'')})`:''}.${o.merge.blockers.length?` Blocked by: ${o.merge.blockers.join(', ')}.`:''}${o.merge.unjustified?` ${o.merge.unjustified}`:''}`:'';
  const area=x.outsideArea?'Outside your area: no comment needed from you.':'',hist=findingHistory(prRounds(r.url,x)),open=hist.filter(h=>OPEN_STATES.includes(h.state));
  const findings=hist.length?`Findings: ${Object.entries(hist.reduce((m,h)=>(m[h.state]=(m[h.state]||0)+1,m),{})).map(([k,n])=>`${n} ${FINDING_WORD[k]||k.replace('-',' ')}`).join(', ')}.`:'';
  const clash=contradictions(x).filter(c=>c.blocks.length).map(c=>c.text).join(' ');
  // The decision's colour carries on to your turn: green for an approval, amber for a comment, red for changes.
  const dTone=approved?'emerald':x.recommendation==='request-changes'?'ruby':'topaz';
  f.push([RJ_DECISION,x.outsideArea?`${verdictWord(x)}, outside your area`:verdictWord(x),[area,x.maintainer&&`Would a maintainer merge it: ${x.maintainer.merge}${x.maintainer.reason?`. ${x.maintainer.reason}`:''}`,x.held&&`The agent recommended approval, but Warp Speed held it. ${x.held.replace(/^Not approved:\s*/,'')}`,clash&&`Check: ${clash}`,findings,mergeText,said,x.summary].filter(Boolean).join(' '),code,dTone]);
  // Autopilot posts on its own; every other review waits for you to read the draft and post it.
  const auto=posted&&Boolean(run.permissions?.postReviews);
  if(auto)f.push([RJ_YOU,'No human step','Autopilot posts once every approval gate passes on this exact head','autopilot',tone]);
  else if(posted)f.push([RJ_YOU,`You ${POSTED_AS[x.posted.event]||'commented'}`,`You read the draft, could edit it, and confirmed posting${x.posted.verified===false?`. GitHub recorded it as ${x.posted.state||'unknown'}.`:''}`,`${POSTED_AS[x.posted.event]||'commented'}\nreview posted`,tone]);
  else{const s=reviewStale(r.url,x.head);f.push(s?[RJ_YOU,'Code changed',`${staleText(s,x.head)} This draft can no longer be posted; review again.`,'review again','topaz']:x.outsideArea?[RJ_YOU,'Your call',`Outside your area, so no action is needed. ${x.comment?'A draft is ready if you want to post it.':'No comment was drafted; write one if you want to post.'}`,'optional',null]:[RJ_YOU,'Your turn',`Draft ready for you to read, edit and post. ${x.summary||''}`.trim(),'your turn',dTone]);}
  if(posted){const out=x.posted.event==='APPROVE'?'approved':x.posted.event==='REQUEST_CHANGES'?'changes requested':'commented, not approved';
  f.push([RJ_YOU+1,`${out[0].toUpperCase()+out.slice(1)} on GitHub`,`Posted ${auto?'by Autopilot as you':'by you'} ${relative(x.posted.at)}`,out,tone,x.posted.url||x.reviewUrl||r.url]);}
 }else if(run.status==='completed')f.push([RJ_DECISION,'No decision returned','The agent finished without a result for this PR','none','ruby']);
 else{
  const at=Math.min(RJ_CHECKS,f.at(-1)[0]+1),said=String((run.progress||[]).filter(s=>s.kind==='message').at(-1)?.text||'').replace(/\s+/g,' ').trim();
  f.push(run.status==='running'?[at,`${RJ[at][1]}…`,rjBrief(said)||'The agent is working','now','amethyst',null,said]:[at,run.status==='stopped'?'Stopped':'Failed',run.error||'The run ended early','stopped','ruby']);
 }
 return f;
}
const rjDemoCheck=(name,ends,fails=[])=>({id:name,name,label:name,icon:rjCheckIcon(name),passed:ends.length,failed:fails.length,running:0,skipped:0,ran:ends.length+fails.length,state:'pass',ticks:ends,fticks:fails,end:Math.max(...ends,...fails)});
const RJ_DEMO={
 autopilot:{label:'Autopilot',kicker:'Review and decide',num:4821,title:'Retry webhook delivery on 5xx',frames:[[0,'@teammate asked you to review #4821','Autopilot picks it up on the next check','@teammate'],[1,'Checked out head 9f2c1ab','In a scratch clone, never your checkout','9f2c1ab'],[2,'Every PR gate is green on this head','CI: green · CodeRabbit: green · PR Advisor: green','3/3 green'],[3,'Read 4 of 4 changed files and the diff','No new findings · webhook.ts, retry.ts, retry.test.ts, config.ts','4/4 files'],[4,'Ran test, lint, typecheck','Every check the review skills call for','3 checks'],[5,'Approved','Every approval gate passed on this exact head','approved','emerald'],[6,'No human step','Autopilot posts once every approval gate passes on this exact head','autopilot','emerald'],[7,'Approved on GitHub','Posted as you, tied to the reviewed commit','approved','emerald']],checks:[rjDemoCheck('bug reproduced, then fixed',[.2]),rjDemoCheck('test',[.7]),rjDemoCheck('lint',[.35]),rjDemoCheck('typecheck',[1])],gates:[rjDemoCheck('CI',[.35]),rjDemoCheck('CodeRabbit',[.65]),rjDemoCheck('PR Advisor',[.95])]},
 copilot:{label:'Copilot',kicker:'Review, you decide',num:4822,title:'Cache parsed DAGs between runs',frames:[[0,'@teammate asked you to review #4822','Copilot picks it up on the next check','@teammate'],[1,'Checked out head 3be07d4','In a scratch clone, never your checkout','3be07d4'],[2,'2 of 3 PR gates confirmed green','CI: green · CodeRabbit: pending · PR Advisor: green','2/3 green','topaz'],[3,'Read 3 of 3 changed files and the diff','2 new findings · dag_cache.py, scheduler.py, test_dag_cache.py','3/3 files','ruby'],[4,'Ran test, lint','Every check the review skills call for','2 checks'],[5,'Not approved: 2 findings','Draft ready: each finding names file:line, impact and fix','not approved','ruby'],[6,'You commented','You read the draft, edited it and confirmed posting','not approved\ncomment posted','ruby'],[7,'Not approved on GitHub','Commented by you, tied to the reviewed commit','not approved','ruby']],checks:[rjDemoCheck('feature exercised',[.2]),rjDemoCheck('test',[.8]),rjDemoCheck('lint',[.4])],gates:[rjDemoCheck('CI',[.35]),{...rjDemoCheck('CodeRabbit',[.65]),passed:0,ran:0,ticks:[],gate:true,state:'warn',word:'pending'},rjDemoCheck('PR Advisor',[.95])]}
};
// Entries per journey: {id, num, title, chip, tone, running, foot, frames}. Filled while rendering, read when applying.
const rjRegistry=new Map(),rj={sel:{},play:{},seen:new Set(),lanes:new Map()};
function rjEntryTone(f){const last=f.at(-1);return last[4]||'amethyst';}
// A PR's reviews, newest first; each knows its round so a replay of several can say which one is playing.
function rjGroups(entries){
 const groups=new Map();
 for(const e of entries)groups.set(e.num,[...(groups.get(e.num)||[]),e]);
 for(const g of groups.values()){g.sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));g.forEach((e,i)=>{e.round=g.length>1?`Review ${g.length-i} of ${g.length}`:'';});}
 return groups;
}
function rjMarkChips(root,key){
 const e=rjEntry(key);
 root.querySelectorAll('.jl-pick').forEach(b=>{const on=Boolean(e)&&b.dataset.num===String(e.num);b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});
}
function rjMarkup(key,entries,{title,text,level,demo=false,cfg=RJ_REVIEW}){
 const groups=rjGroups(entries),last=cfg.stations.length-1,step=100/last;
 rjRegistry.set(key,{entries,demo,groups,cfg});
 if(!entries.some(e=>e.id===rj.sel[key]))rj.sel[key]=entries[0]?.id;
 const sel=entries.find(e=>e.id===rj.sel[key])||entries[0];
 if(cfg.kind==='review'&&!demo)loadPeerGates(sel?.url);
 const running=entries.some(e=>e.running),H=JL_H,Y=JL_Y,wave=`M0 ${Y} L1000 ${Y}`,clip=`rj-lit-${key}`;
 // One chip per PR, showing its latest review; earlier reviews play from the Replay menu or the table.
 const chips=[...groups.values()].map(g=>{const e=g[0],on=e.num===sel.num;
  return `<button class="jl-pick tone-${e.tone} ${on?'on':''}" data-do="rjPick" data-key="${esc(key)}" data-id="${esc(e.id)}" data-num="${esc(e.num)}" aria-pressed="${on}">${gemDot(e.tone,g.some(x=>x.running)?'pulse':'')}<b>${demo?esc(e.chip):esc(e.badge||`#${e.num}`)}</b><span>${esc(demo?e.kicker:e.chip)}</span>${g.length>1?`<small class="jl-idle">${g.length} reviews</small>`:''}</button>`;}).join('');
 return `<section class="jl jl-journey panel compact rj" id="rj-${esc(key)}" data-key="rj-${esc(key)}" data-rj="${esc(key)}" aria-label="${{triage:'Triage journey',issue:'Issue journey'}[cfg.kind]||'Review journey'}">
 <header class="jl-compact-head"><span class="jl-live-dot ${running||demo?'':'quiet'}"></span><strong>${esc(title)}</strong>${text?`<span class="muted">${esc(text)}</span>`:''}</header>
 <div class="jl-stage mode-live" data-tone="${esc(sel.tone)}"><span class="jl-glow" aria-hidden="true"><i></i></span>
  <div class="jl-top"><div class="jl-facts"><span class="jl-fact live ${running||demo?'':'quiet'}"><i></i>${demo?'Simulation':running?({triage:'Triaging',issue:'Running'}[cfg.kind]||'Reviewing'):'Recorded run'}</span><span class="jl-fact"><i></i><span class="rj-source"></span></span></div><div class="rj-rounds" role="group" aria-label="Reviews of this PR"></div><div class="rj-corner"><span class="jl-level">${esc(level)}</span><div class="jl-acts">${cfg.kind==='review'?`<button type="button" class="jl-replay" data-do="rjMatrix" data-key="${esc(key)}" title="Every step and check of this review">${icon('check')}<span>Readiness matrix</span></button>`:''}<div class="jl-menu rj-menu"></div></div></div></div>
  <div class="jl-track"><div class="jl-inner">
   <svg class="jl-sky" viewBox="0 0 1000 ${H}" preserveAspectRatio="none" aria-hidden="true"><clipPath id="${esc(clip)}" class="jl-lit-clip"><rect x="0" y="0" height="${H}" width="0"/></clipPath><path class="jl-wave" d="${wave}"/><path class="jl-wave lit" d="${wave}" clip-path="url(#${esc(clip)})"/></svg>
   <svg class="jl-sky jl-orbits" viewBox="0 0 1000 ${H}" aria-hidden="true"></svg>
   <ol class="jl-stations">${cfg.stations.map(([ic,label,sub],i)=>`<li class="jl-station go ${i===last?'crown':''} ${i===cfg.checks?'has-island':''}" style="left:${i*step}%;top:${Y}px" data-do="rjStationGo" data-key="${esc(key)}" data-station="${i}"><span class="jl-gem">${icon(ic)}</span><span class="jl-label"><strong>${label}</strong><small data-sub="${esc(sub)}">${esc(sub)}</small></span>${i===cfg.ignite?'<i class="tj-flame" aria-hidden="true"><b></b></i>':''}</li>`).join('')}</ol>
   ${cfg.checks>=0?`<div class="jl-island" style="left:${cfg.checks*step}%;top:${Y+ISLAND.top}px" aria-hidden="true"><i class="jl-island-stem"></i><div class="jl-island-pill"></div><i class="jl-island-spine"></i><ol class="jl-island-lanes"></ol><span class="jl-island-dots"></span></div>`:''}
   <span class="jl-trail" aria-hidden="true">${'<i></i>'.repeat(8)}</span>
   <span class="jl-orb" style="left:0%;top:${Y}px" aria-hidden="true"><i class="jl-orb-ring"></i><i class="jl-orb-ring late"></i><i class="jl-orb-star"></i><i class="jl-orb-core"></i><span class="jl-witch">${WITCH_SVG}</span><span class="jl-plane">${PLANE_SVG}</span></span>
   <i class="jl-pin" style="left:0%" aria-hidden="true"></i>
   <div class="jl-rider" style="--x:0"><article class="jl-ticket"><div class="jl-stub"><span class="jl-ticket-gem"></span><span class="jl-num"></span></div><div class="jl-ticket-body"><span class="jl-status"></span><strong class="jl-title"></strong><footer><span class="rj-foot"></span></footer></div></article></div>
  </div></div>
  <div class="jl-caption" aria-live="polite"><h3></h3><p></p></div>
  ${['review','triage'].includes(cfg.kind)&&!demo?'<div class="rj-harness"></div>':''}
  <div class="jl-controls live"><div class="jl-picker" role="group" aria-label="Reviews">${chips}</div></div>
 </div>
</section>`;
}
function rjEntry(key){const reg=rjRegistry.get(key);return reg?.entries.find(e=>e.id===rj.sel[key])||reg?.entries[0];}
function rjPlace(root,u){const x=u*100,rider=root.querySelector('.jl-rider'),pin=root.querySelector('.jl-pin'),orb=root.querySelector('.jl-orb');if(rider){rider.style.setProperty('--x',x);rider.style.translate='';}if(pin){pin.style.left=x+'%';pin.style.translate='';}if(orb&&!jlRoot(root).island){orb.style.left=x+'%';orb.style.top=JL_Y+'px';orb.style.translate='';orb.glide=null;}jlSetLit(root,u);}
function rjFly(root,key,from,to){
 const lane=rj.lanes.get(key)||{};rj.lanes.set(key,lane);cancelAnimationFrame(lane.raf);lane.flying=false;
 const last=rjLast(key);
 if(from===to||reducedMotion()){rjPlace(root,to/last);jlPing(root,to);return;}
 lane.flying=true;
 const dur=Math.min(1500,520+Math.abs(to-from)*280),t0=performance.now(),hist=[],orbOn=r=>!jlRoot(r).island;
 let E=glideEls(root),G=glideStart(E,{x:from/last*100,y:JL_Y},orbOn(root));
 E.orb?.classList.add('flying');root.querySelector('.jl-trail')?.classList.add('flying');
 const frame=now=>{
  const cur=document.querySelector(`[data-rj="${key}"]`);if(!cur){lane.flying=false;return;}
  if(cur!==E.r){E=glideEls(cur);G=glideStart(E,G,orbOn(cur),false);glideAdopt(cur);}
  const raw=Math.min(1,(now-t0)/dur),t=raw<.5?4*raw**3:1-(-2*raw+2)**3/2,u=(from+(to-from)*t)/last;
  hist.unshift({x:u*100,y:JL_Y});hist.length=Math.min(hist.length,E.trail.length*2);
  glideMove(E,G,{x:u*100,y:JL_Y},raw,orbOn(cur),hist);jlSetLit(cur,u);
  if(raw<1)lane.raf=requestAnimationFrame(frame);else{lane.flying=false;glideEnd(E,hist);rjPlace(cur,to/last);cur.querySelector('.jl-orb')?.classList.remove('flying');cur.querySelector('.jl-trail')?.classList.remove('flying');jlPing(cur,to);}
 };
 lane.raf=requestAnimationFrame(frame);
}
// A station label fits two short lines under its gem; the ticket and the hover title keep the full summary.
function stationShort(t){
 const lines=String(t||'').split('\n').slice(0,2);
 return lines.map(l=>l.split(' · ')[0]).join('\n');
}
// The sub-stations a frame opens while playing, or null when its station has none.
function rjLanesAt(key,e,at){
 const cats=(e.islands||{[rjCfg(key).checks]:e.checks})[at];
 return at==null||!cats?.length||at===rjCfg(key).checks&&cats.length<2?null:cats;
}
function rjIslandCats(key,e,step){
 return reducedMotion()?null:rjLanesAt(key,e,e.frames[step]?.[0]);
}
function rjApply(root,from=null){
 const key=root.dataset.rj,e=rjEntry(key);if(!e)return;
 const p=rj.play[key],step=p&&p.id===e.id?Math.min(p.i,e.frames.length-1):e.frames.length-1;
 // A station with sub-stations is judged only once their lanes gather back, so the verdict never flips mid-run.
 const hold=Boolean(p&&p.id===e.id&&p.revealed!==step&&rjIslandCats(key,e,step));
 const fr=hold?[...e.frames[step]]:e.frames[step];if(hold){fr[3]='checking';fr[4]='amethyst';}
 const node=fr[0],seen=new Map(e.frames.slice(0,step).map(x=>[x[0],x]).concat([[node,fr]])),tone=fr[4]||(step===e.frames.length-1?e.tone:'amethyst');
 const stage=root.querySelector('.jl-stage');stage.dataset.tone=tone;stage.classList.toggle('idle',!e.running&&!p);
 const ig=rjCfg(key).ignite;
 root.querySelectorAll('.jl-station').forEach((el,i)=>{
  const hit=seen.get(i),sub=el.querySelector('.jl-label small');
  // Launch: the rocket lights once the pointer lands on it, and stays on the pad; a blocked launch stays dark.
  if(ig!=null){if(i!==node||tone==='ruby')el.classList.remove('ignite');else if(i===ig&&(from==null||from===node)&&!rj.lanes.get(key)?.flying)el.classList.add('ignite');}
  el.classList.toggle('done',Boolean(hit)&&i!==node);el.classList.toggle('active',i===node);el.classList.toggle('off',!hit&&i<node&&!e.running);
  const lanes=hit&&i!==RJ_DECISION&&rjLanesAt(key,e,i),full=hit&&i===RJ_DECISION?hit[1]:lanes?(hold&&i===node?`0/${laneTally(lanes).total} checking`:laneSummary(lanes)):hit?.[3]||sub.dataset.sub;
  el.classList.toggle('where',Boolean(hit));sub.textContent=stationShort(full);sub.title=full!==sub.textContent?full:'';
  const broken=i===node&&tone==='ruby'&&!['not approved','autopilot'].includes(fr[3])&&!/comment posted$/.test(fr[3]||'')&&fr[0]!==RJ_LAST;
  if(el.classList.contains('failed')!==broken){el.classList.toggle('failed',broken);el.querySelector('.jl-gem').innerHTML=icon(broken?'alert':rjCfg(key).stations[i][0]);}
 });
 const h3=root.querySelector('.jl-caption h3');h3.innerHTML=fr[5]?`<a href="${esc(fr[5])}" target="_blank" rel="noopener noreferrer">${esc(fr[1])}</a>`:esc(fr[1]);
 const cap=root.querySelector('.jl-caption p');cap.textContent=rjBrief(fr[2],100);cap.title=fr[6]||fr[2]||'';
 const numEl=root.querySelector('.jl-num');numEl.textContent=e.badge||`#${e.num}`;numEl.classList.toggle('is-date',Boolean(e.badge));root.querySelector('.jl-status').textContent=String(fr[3]||'').replace(/\n/g,' · ');root.querySelector('.jl-title').textContent=e.title||`Pull request #${e.num}`;
 root.querySelector('.rj-foot').textContent=e.foot||'';
 const harness=root.querySelector('.rj-harness');
 const harnessHtml=e.harness?`<span class="rj-harness-label">Harness</span>${e.harness}`:'';
 if(harness&&harness.dataset.html!==harnessHtml){harness.dataset.html=harnessHtml;harness.innerHTML=harnessHtml;}root.querySelector('.rj-source').textContent=e.source||'';
 const g=rjRegistry.get(key)?.groups?.get(e.num)||[e],n=g.length;
 // Review 1 … Review N for the PR shown, oldest first; the one playing is lit, each plays on its own.
 root.querySelector('.rj-rounds').innerHTML=n>1?[...g].reverse().map((x,i)=>`<button type="button" class="rj-round tone-${x.tone} ${x.id===e.id?'on':''}" data-do="rjPick" data-key="${esc(key)}" data-id="${esc(x.id)}" aria-pressed="${x.id===e.id}" title="${esc(`${x.chip}${x.at?` · ${exactTime(x.at)}`:''}`)}">${gemDot(x.tone,x.running?'pulse':'')}Review ${i+1}</button>`).join(''):'';
 const what=k=>k===1?'Latest review':k===n&&n>3?`All ${n} reviews`:`Last ${k} reviews`;
 const list=!p&&n>1?`<div class="jl-menu-list" role="menu">${Array.from({length:n},(_,i)=>n-i).map(k=>`<button type="button" role="menuitem" data-do="rjReplay" data-key="${esc(key)}" data-n="${k}" title="${esc(k===1?'Plays the latest review of this PR.':`Plays the last ${k} reviews of this PR, oldest first, ending on the latest.`)}">${what(k)}</button>`).join('')}</div>`:'';
 root.querySelector('.rj-menu').innerHTML=`<button type="button" class="jl-replay rj-play" data-do="rjPlay" data-key="${esc(key)}" aria-pressed="${Boolean(p)}" title="${p?'Pause':n>1?`Plays the last ${n} reviews of this PR, oldest first`:'Plays this review from the start'}">${icon(p?'stop':'refresh')}<span>${p?'Pause':'Replay'}</span></button>${list}`;
 const last=rjLast(key),review=rjCfg(key).kind==='review';
 if(jlRoot(root).island){const u=node/last,rider=root.querySelector('.jl-rider');if(rider){rider.style.setProperty('--x',u*100);rider.style.translate='';}const pin=root.querySelector('.jl-pin');if(pin){pin.style.left=u*100+'%';pin.style.translate='';}jlSetLit(root,u);jlIslandPaint(root);return;}
 if(from!=null&&from!==node)rjFly(root,key,from,node);else if(!rj.lanes.get(key)?.flying)rjPlace(root,node/last);
 if(p&&p.id===e.id&&review)rjCelebrate(root,key,e,step,from);
 if(!rjRegistry.get(key)?.demo&&(p&&p.id===e.id||reducedMotion()))setTimeout(()=>review?rjDockAt(e,step):ijDockAt(key,e,step),rjFlyMs(from,node));
}
// Playing a review onto its outcome: an approval sprays treats off its last station, a rejection breaks a heart at Decision.
function rjCelebrate(root,key,e,step,from){
 const p=rj.play[key],fr=e.frames[step];if(!p||reducedMotion()||rjRegistry.get(key)?.demo)return;
 const posted=e.frames.some(f=>f[0]===RJ_LAST);
 const kind=fr[3]==='not approved'&&fr[0]===RJ_DECISION?'rejected':(fr[3]==='approved'&&fr[0]===RJ_DECISION&&!posted)||(fr[0]===RJ_LAST&&fr[4]==='emerald')?'approved':null;
 if(!kind||(p.fired||=new Set()).has(step))return;
 p.fired.add(step);
 setTimeout(()=>{const cur=document.querySelector(`[data-rj="${key}"]`),gem=cur?.querySelectorAll('.jl-station')[fr[0]]?.querySelector('.jl-gem');if(!gem||rj.play[key]!==p&&rj.sel[key]!==e.id)return;
  kind==='approved'?approvedBurst(gem,pageStyle(),{rider:cur.querySelector('.jl-orb')}):rejectedBurst(gem,pageStyle());},rjFlyMs(from,fr[0])+120);
}
const rjFlyMs=(from,to)=>from==null||from===to||reducedMotion()?0:Math.min(1500,520+Math.abs(to-from)*280);
// At Validate, a review that ran two or more checks opens their lanes once the pointer lands; returns how long that holds the frame.
function rjVisit(root,key,from){
 const p=rj.play[key],e=rjEntry(key);if(!p||!e)return 0;
 const fr=e.frames[p.i],at=fr?.[0],cats=rjIslandCats(key,e,p.i);
 if(!cats)return 0;
 const wait=rjFlyMs(from,at),i=p.i,gates=cats.every(c=>c.gate);
 p.island=setTimeout(()=>{const q=rj.play[key],cur=document.querySelector(`[data-rj="${key}"]`);
  if(q===p&&q.i===i&&cur)jlIsland(cur,cats,{num:e.id,station:at,step:100/rjLast(key)});},wait);
 p.reveal=setTimeout(()=>{const cur=document.querySelector(`[data-rj="${key}"]`);if(rj.play[key]===p&&p.i===i){p.revealed=i;if(cur)rjApply(cur);}},wait+islandTimes(1,gates).home);
 return wait+islandMsFor(cats);
}
function rjStop(key){
 clearTimeout(rjWaits.get(key));rjWaits.delete(key);
 const p=rj.play[key];if(p){clearTimeout(p.timer);clearTimeout(p.island);clearTimeout(p.reveal);}delete rj.play[key];
 const root=document.querySelector(`[data-rj="${key}"]`);if(root&&jlRoot(root).island)jlIslandClose(root);
}
// The last n reviews of the PR shown, oldest first, ending on its latest.
function rjReplayLast(key,n){
 const e=rjEntry(key),g=e&&(rjRegistry.get(key)?.groups?.get(e.num)||[e]);if(!g)return;
 const ids=g.slice(0,n).map(x=>x.id).reverse();
 rj.sel[key]=ids[0];rjStart(key,ids.slice(1));
}
// queue: ids of the reviews still to play after this one, oldest first (Replay → Last N reviews).
// at: the frame to start on; from: the station the pointer flies from to reach it.
// GitHub's gates replace the review's own record when they load, so playback waits briefly for them.
const rjWaits=new Map();
function rjStart(key,queue=[],{at=0,from=null}={},tries=0){
 clearTimeout(rjWaits.get(key));rjWaits.delete(key);
 const e0=rjEntry(key),g=e0?.url&&!rjRegistry.get(key)?.demo?peerGates.get(e0.url):undefined;
 if(e0?.url&&!rjRegistry.get(key)?.demo&&(!g||g.loading)&&tries<20){loadPeerGates(e0.url);rjWaits.set(key,setTimeout(()=>rjStart(key,queue,{at,from},tries+1),150));return;}
 rjStop(key);const e=rjEntry(key);if(!e)return;
 rj.play[key]={id:e.id,i:Math.min(at,e.frames.length-1),queue};
 const root=document.querySelector(`[data-rj="${key}"]`);if(root){rjMarkChips(root,key);rjApply(root,from);}
 const tick=()=>{
  const p=rj.play[key],cur=rjEntry(key);if(!p||!cur||cur.id!==p.id)return;
  const prev=cur.frames[p.i][0];p.i++;
  const r=document.querySelector(`[data-rj="${key}"]`);
  if(!r){delete rj.play[key];return;}
  if(p.i>=cur.frames.length){
   const next=p.queue.find(id=>rjRegistry.get(key)?.entries.some(x=>x.id===id));
   if(next){p.i=cur.frames.length-1;rjApply(r);p.timer=setTimeout(()=>{rj.sel[key]=next;rjStart(key,p.queue.slice(p.queue.indexOf(next)+1));},RJ_BEAT);return;}
   delete rj.play[key];rjApply(r);if(rjRegistry.get(key)?.demo)rj.play[key]={id:cur.id,i:cur.frames.length-1,queue:[],timer:setTimeout(()=>{delete rj.play[key];const reg=rjRegistry.get(key),i=reg.entries.findIndex(x=>x.id===rj.sel[key]);rj.sel[key]=reg.entries[(i+1)%reg.entries.length].id;rjStart(key);},JOURNEY_HOLD)};return;}
  rjApply(r,prev);
  p.timer=setTimeout(tick,RJ_BEAT+rjVisit(r,key,prev));
 };
 rj.play[key].timer=setTimeout(tick,RJ_BEAT+(root?rjVisit(root,key,from):0));
}
function rjMount(){
 document.querySelectorAll('[data-rj]').forEach(root=>{
  const key=root.dataset.rj,e=rjEntry(key);jlLayout(root);rjApply(root);
  const first=`${key}:${e?.id}`,demo=rjRegistry.get(key)?.demo;
  if(e&&demo&&!rj.seen.has(first)&&!rj.play[key]&&!reducedMotion()){rj.seen.add(first);rjStart(key);}
  if(e&&!demo&&!rj.play[key]&&key.startsWith('issue-'))ijDockAt(key,e,e.frames.length-1);
 });
}
// Each station's lanes carry the reason for its colour: a gate the review never confirmed, and how much of the change it read.
const unconfirmedLane=l=>l.state==='pass'&&l.agent&&l.agent!=='confirmed green'?{...l,state:'warn',gate:true,word:'green, unconfirmed',reason:`Green on GitHub; the review ${l.agent}.`}:l;
function filesLane(code){
 if(!code?.changed)return [];
 const all=code.diff||code.opened.length>=code.changed,word=code.diff?'read the diff':`${code.opened.length}/${code.changed} files`;
 return [{id:'files-read',name:'Changed files read',label:'Changed files read',icon:'file',state:all?'pass':'warn',gate:true,word,passed:0,failed:0,running:0,skipped:0,ran:0,ticks:[],fticks:[],end:.05,
  reason:all?'The review read every changed line.':`The review opened ${code.opened.length} of the ${code.changed} changed files and did not read the diff.`}];
}
function reviewJourneyEntries(rows,titleOf,requesterOf){
 return rows.map(r=>{const requester=requesterOf(r),said=rjGates(r.run,r.result),github=rjGithubGates(r,said),g=peerGates.get(r.url),loading=!github&&(!g||g.loading),frames=rjFrames(r,requester,github,loading),agent=AGENT_NAMES[r.run.agent]||r.run.agent||'';
  const decided=r.run.status==='completed'&&r.result,approved=decided&&reviewRec(r.result)==='approve';
  const chip=decided?`${verdictWord(r.result).toLowerCase()}${r.result.posted?' · posted':''}`:frames.at(-1)[3];
  const skills=[...new Set([...runSkills(r.run),...(r.result?.skills||[])])].map(name=>({name,state:'pass',status:'read',detail:'Loaded before the review.'}));
  const code=rjCodeReview(r.run,r.result,{files:peerGates.get(r.url)?.pr?.files}),checks=rjChecks(r.run,r.result);
  return {id:`${r.run.id}:${r.number}`,num:r.number,url:r.url,at:r.run.startedAt,title:titleOf(r.url),chip,harness:reviewHarness(r),skills,subs:{[RJ_DECISION]:rjCoverage(r.result).map(c=>({name:`${c.station}: ${c.name}`,state:c.covered?'pass':'warn',status:c.covered?'in comment':'not in comment',detail:c.detail})),[RJ_CODE]:rjCodeRows(code)},tone:decided?(approved?'emerald':reviewRec(r.result)==='request-changes'?'ruby':'topaz'):rjEntryTone(frames),running:r.run.status==='running',frames,checks,islands:{[RJ_GATES]:github?github.lanes.map(unconfirmedLane):loading?[]:said,[RJ_CODE]:[...filesLane(code),...rjAreas(r.result)],[RJ_CHECKS]:[...rjProofSteps(r.result),...checks],[RJ_DECISION]:rjDecisionLanes(r,github,said)},
   foot:[requester&&`@${requester}`,agent,r.run.agentModel].filter(Boolean).join(' · '),source:`Warp Speed review · ${exactTime(r.run.startedAt)}`};});
}
function reviewDemoJourney(){
 const entries=Object.entries(RJ_DEMO).map(([k,d])=>({id:k,num:d.num,title:d.title,chip:d.label,kicker:d.kicker,tone:k==='autopilot'?'emerald':'sapphire',running:false,frames:d.frames,checks:d.checks,islands:{[RJ_GATES]:d.gates,[RJ_CHECKS]:d.checks},foot:d.kicker,source:'Example review'}));
 return rjMarkup('guide-review',entries,{title:'PR Review Journey',text:'Autopilot reviews and posts its decision. Copilot reviews and leaves the decision to you. Off only notifies you.',level:'Review · simulation',demo:true});
}
const RM_TONE={pass:'green',fail:'red',warn:'amber',run:'purple',skip:'muted',pending:'muted'};
// The review shown in a journey, as a right-side drawer: each step, then every check that step made.
function rjMatrixDrawer(key){
 const draw=()=>{
  const e=rjEntry(key);if(!e)return '<p>This review is no longer available.</p>';
  const steps=rjMatrix(e,rjCfg(key).stations),all=steps.flatMap(s=>s.checks);
  const count=st=>all.filter(c=>c.state===st).length,open=count('warn')+count('fail');
  const row=(s,sub)=>`<tr class="rm-${sub?'check':'step'} ready-${esc(s.state)}"><th scope="row">${sub?esc(s.name):`${icon(s.icon)}${esc(s.label)}`}</th><td>${gemDot(RM_TONE[s.state]||'muted')}${esc(s.status||'')}</td><td>${sub&&s.agent?`${gemDot(s.agent==='confirmed green'?'green':s.agent==='reported failing'?'red':s.agent==='failure was in another group'||s.agent==='not applicable'?'muted':'amber')}${esc(s.agent)}`:''}</td><td class="ready-evidence">${sub?esc(s.detail):`${s.title?`<strong>${s.link?`<a href="${esc(s.link)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>`:esc(s.title)}</strong>`:''}${s.detail?`<span>${esc(rjBrief(s.detail,240))}</span>`:''}`}</td></tr>`;
  return `<header class="drawer-head"><div><small>${esc(e.source||'Review')}${e.round?` · ${esc(e.round)}`:''}</small><h2 id="dialog-title">#${esc(e.num)} ${esc(e.title||'')}</h2><div class="drawer-meta">${badge(e.chip,e.tone==='emerald'?'green':e.tone==='ruby'?'red':'amber')}${e.foot?`<span class="muted">${esc(e.foot)}</span>`:''}${e.url?`<a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">GitHub ${icon('external')}</a>`:''}</div></div></header>
  ${e.harness?`<section class="drawer-section"><h3>Harness</h3><div class="rj-harness">${e.harness}</div></section>`:''}
  <section class="drawer-section readiness"><header class="row-between"><h3>Readiness matrix</h3>${e.url?`<a class="link-button" href="${esc(e.url)}/checks" target="_blank" rel="noopener noreferrer">All checks on GitHub ${icon('external')}</a>`:''}</header>
   <div class="ready-summary tone-${open?'topaz':'emerald'}"><div><strong>${open?`${plural(open,'item')} not confirmed`:'Every recorded check passed'}</strong><p>${plural(steps.filter(s=>!['skip','pending'].includes(s.state)).length,'step')} of ${steps.length} recorded · ${count('pass')} of ${plural(all.length,'check')} passed${count('fail')?` · ${count('fail')} failed`:''}${count('warn')?` · ${count('warn')} open`:''}.</p><small>Only what this review run recorded. Open the PR on GitHub for its live state.</small></div></div>
   <div class="table-scroll"><table class="data-table readiness-table rm-table"><thead><tr><th>Step or check</th><th title="For PR gates, what GitHub shows now. For other steps, what the review run recorded.">Result</th><th title="What the review itself concluded about the same gate on the head it reviewed. Disagreement with Result means GitHub changed since, or the review missed it.">Review said</th><th>Evidence</th></tr></thead><tbody>${steps.map(s=>row(s)+s.checks.map(c=>row(c,true)).join('')).join('')}</tbody></table></div>
  </section>`;
 };
 openModal(draw(),{kind:'drawer',label:'dialog-title',render:draw});
}
// Where a skill comes from for a project: the repository (inherited), Warp Speed's adapter (added, or Warp Speed's own copy of a
// repository skill), or the user's own skill folders. Null until the project's harness has loaded.
const SKILL_ORIGIN_ORDER={project:0,warpspeed:1,personal:2};
function skillOrigin(d,name){
 if(!d)return null;
 const a=d.added?.find(s=>s.name===name),i=d.inherited?.skills.find(s=>s.name===name),me=d.personal?.find(s=>s.name===name);
 if(a)return {kind:'warpspeed',label:a.copyOfProject?'Warp Speed copy':'Warp Speed',tip:a.copyOfProject?`Warp Speed's project adapter keeps its own copy of this ${d.inherited?.repo||'project'} skill`:'Added by warpspeed\'s project adapter'};
 if(i)return {kind:'project',label:'Project',tip:`Inherited from ${d.inherited.repo}`};
 if(me)return {kind:'personal',label:'Yours',tip:`Your own skill, ${me.path}`};
 return null;
}
const skillSrc=o=>o?`<i class="skill-src src-${o.kind}">${esc(o.label)}</i>`:'';
const PEER_REVIEW_GUIDE={'nvidia/nemoclaw':'projects/nemoclaw/references/peer-review.md'};
function reviewHarness(r){return runHarness(r.run,r.run.scope?.[0]||r.url?.split('/').slice(3,5).join('/'),r.result?.skills);}
// Agent, model and the skills a run read, each tagged by origin: the project's own, Warp Speed's adapter, or the user's.
function runHarness(run,repo,reported=[]){
 const agent=AGENT_NAMES[run.agent]||run.agent||'',model=run.agentModel||(run.model&&modelLabel(run.model))||'';
 const p=harnessProject({repo}),h=p?harnessLoad(p.id):null;
 const skills=[...new Set([...runSkills(run),...(reported||[])])].map(s=>({s,o:skillOrigin(h?.data,s)})).sort((a,b)=>(SKILL_ORIGIN_ORDER[a.o?.kind]??3)-(SKILL_ORIGIN_ORDER[b.o?.kind]??3));
 if(!agent&&!skills.length)return '<span class="muted">Not recorded</span>';
 const d=h?.data,guide=p&&run.kind==='review'&&PEER_REVIEW_GUIDE[String(repo).toLowerCase()];
 const reads=runReads(run)||'',opened=id=>reads.includes(`library/${id}`);
 const standing=run.standing&&(state.standing||[]).find(s=>s.id===run.standing);
 const own=[standing&&`<button type="button" class="tag tone-muted skill-tag" data-do="showStanding" data-id="${esc(standing.id)}" title="Standing instructions sent with this run's prompt. Show them">${skillSrc({kind:'warpspeed',label:'Standing'})}<b>${esc(standing.label)}</b></button>`,
  ...[d?.warpspeed&&[d.warpspeed.id,'Warp Speed','Warp Speed skill','Warp Speed\'s own workflow'],d?.adapter&&[d.adapter.id,'Adapter',`${p.name} adapter`,`Warp Speed's ${p.name} adapter: repository policy and routing`],guide&&[guide,'Adapter','Review guide',`Warp Speed's ${p.name} maintainer review guide: the PR gates, proof by kind of change, and review areas`]].filter(x=>x&&opened(x[0]))
  .map(([id,label,name,tip])=>`<button type="button" class="tag tone-muted skill-tag" data-do="harnessDoc" data-project="${esc(p.id)}" data-id="${esc(id)}" title="${esc(`${tip}. Show it`)}">${skillSrc({kind:'warpspeed',label})}<b>${esc(name)}</b></button>`)].filter(Boolean).join('');
 const ownN=own.split('class="tag tone-muted skill-tag"').length-1;
 const counts=!d?[['Docs and skills',ownN+skills.length]]:[['Warp Speed',ownN],...[...new Set(skills.map(x=>x.o?.label||'Other'))].map(l=>[l==='Project'&&p?p.name:l,skills.filter(x=>(x.o?.label||'Other')===l).length])].filter(([,n])=>n);
 const more=counts.length?`<button type="button" class="tag tone-muted harness-more" data-do="harnessMore" aria-expanded="false" title="Show every Warp Speed doc and skill this run read">${counts.map(([l,n])=>`${esc(l)} ${n}`).join(' · ')}<i>Show all</i><i>Hide</i></button>`:'';
 return `<span class="review-agent">${esc(agent||'Agent')}</span><small class="review-model">${model?esc(model):'Model not recorded'}</small>${more}<span class="harness-all">${own}${skills.length?`<span class="review-skills" ${p&&!h?.data?`data-harness-wait="${esc(p.id)}"`:''}>${skills.map(({s,o})=>`<button type="button" class="tag tone-muted skill-tag" data-do="showSkill" data-name="${esc(s)}" title="${esc(o?`${o.tip}. Show skill details`:'Show skill details')}">${skillSrc(o)}${esc(s)}</button>`).join('')}</span>`:'<small class="review-model">No skills recorded</small>'}</span>`;
}
function reviewRunHistory(runs,p){
 const rows=reviewRows(runs).sort((a,b)=>String(b.run.startedAt).localeCompare(String(a.run.startedAt)));if(!rows.length)return '';
 // One row per PR for its latest review; earlier reviews sit under it as sub-rows, newest first.
 const groups=[...rows.reduce((m,r)=>m.set(r.url,[...(m.get(r.url)||[]),r]),new Map()).values()];
 const showOlder=olderIssueRuns.has('review:'+p.id),shownGroups=showOlder?groups:groups.slice(0,REVIEW_ROWS_SHOWN),older=groups.length-shownGroups.length,shown=shownGroups.flat();
 const title=url=>state.prs.find(x=>x.url===url)?.title||reviewRequestsFor(null).find(i=>i.url===url)?.title||runs.find(r=>r.prTitles?.[url])?.prTitles[url]||'';
 const author=r=>r.run.prAuthors?.[r.url]||state.prs.find(x=>x.url===r.url)?.author?.login||reviewRequestsFor(null).find(i=>i.url===r.url)?.author||'';
 const requester=r=>r.run.requestedBy?.[r.url]?.login||author(r);
 const busy=reviewBlocker(),rowsRunning=url=>runs.some(x=>x.status==='running'&&(x.reviewUrls||[]).includes(url));
 // Reruns the review under the current rules and leaves posting to you, even with Autopilot on.
 const againButton=url=>`<span ${busy?`title="${esc(busy.long)}"`:''}><button class="button ghost compact" data-do="reviewRequested" data-manual="1" data-url="${esc(url)}" ${busy?'disabled':''} title="Review this PR again with the current review rules. Nothing is posted until you choose to.">${icon('refresh')}Review again</button></span>`;
 // Rounds count every review of a PR, oldest first; only the newest one is current.
 const rounds=new Map(),byPr=new Map();
 for(const r of [...rows].sort((a,b)=>String(a.run.startedAt).localeCompare(String(b.run.startedAt)))){const n=(byPr.get(r.url)||0)+1;byPr.set(r.url,n);rounds.set(`${r.run.id}:${r.number}`,n);}
 const round=r=>{const k=`${r.run.id}:${r.number}`,n=rounds.get(k),of=byPr.get(r.url),head=r.result?.posted?.head||r.result?.head;
  if(of<2)return '';
  return `<small class="review-round">Review ${n} of ${of}${head?` · <code>${esc(head.slice(0,7))}</code>`:''}${n<of?' · <em>Superseded</em>':''}</small>`;};
 const journey=rjMarkup(`review-${p.id}`,reviewJourneyEntries(shown,title,requester),{title:'PR Review Journey',text:'',level:`${p.repo} · real stages`});
 // The table shows each PR's latest review; its earlier attempts open beneath it on request.
 const earlier=url=>{const n=byPr.get(url)-1;if(n<1)return '';const open=reviewRoundsOpen.has(url);
  return `<button type="button" class="link-button review-earlier" data-do="toggleReviewRounds" data-id="${esc(url)}" aria-expanded="${open}">${open?'Hide earlier reviews':`Show ${plural(n,'earlier review')}`} ${icon(open?'up':'down')}</button>`;};
 const listed=shownGroups.flatMap(g=>reviewRoundsOpen.has(g[0].url)?g:[g[0]]);
 return `${journey}<section class="panel issue-run-history review-history"><header class="panel-head"><h3>Reviews</h3><span class="count">${groups.length}</span></header><div class="table-scroll"><table class="data-table"><thead><tr><th>Date</th><th>PR</th><th>Requested by</th><th>Decision</th><th>Harness</th><th>Logs</th></tr></thead><tbody>${listed.map(r=>{
  const key=`${r.run.id}:${r.number}`,expanded=expandedIssueRuns.has(key),name=title(r.url),asked=r.run.requestedBy?.[r.url],old=rounds.get(key)<byPr.get(r.url);
  const pr=old?`<span class="review-sub-mark" aria-hidden="true">↳</span>${round(r)}`:`<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">#${r.number}</a>${name?` <span class="review-pr-title">${esc(name)}</span>`:''}${r.run.autoReview?' '+badge(r.run.autoReview==='autopilot'?'Autopilot':'Copilot','muted'):''}${round(r)}${earlier(r.url)}`;
  return `<tr class="${old?'review-superseded':byPr.get(r.url)>1?'review-has-subs':''}"><td class="review-date">${esc(exactTime(r.run.startedAt))}</td><td>${pr}</td><td>${asked?`@${esc(asked.login)}${asked.team?`<small class="review-via">via ${esc(asked.team)}</small>`:''}`:author(r)?`@${esc(author(r))}`:'<span class="muted">Looking up</span>'}</td><td>${reviewDecision(r)}</td><td><div class="harness-box">${reviewHarness(r)}</div></td><td class="review-logs"><div class="review-log-actions">${r.run.status==='running'?`<button class="button amber compact" data-command-stop="${esc(r.run.id)}">Stop</button>`:''}${!old&&r.run.status!=='running'&&!rowsRunning(r.url)?againButton(r.url):''}<button class="button ghost compact" data-do="toggleReviewRun" data-id="${esc(key)}" aria-expanded="${expanded}">${expanded?'Hide':'View'} ${icon(expanded?'down':'right')}</button></div></td></tr>${expanded?`<tr class="issue-run-expanded"><td colspan="6"><div class="issue-run-detail">${reviewRunDetails(r.run,r.number)}</div></td></tr>`:''}`;}).join('')}</tbody></table></div>${older||showOlder?`<footer class="issue-run-older"><button class="link-button" data-do="toggleOlderReviewRuns" aria-expanded="${showOlder}">${showOlder?'Show fewer':`Show ${plural(older,'older PR')}`} ${icon(showOlder?'up':'down')}</button></footer>`:''}</section>${reviewDock()}`;
}
/* The journey reaching an unposted review's Decision raises its posting actions; id is "<run id>:<PR number>". Only a
   PR's latest review qualifies, and it goes away once posted or dismissed. */
const reviewDockDismissed=new Set();let reviewDockId=null;
function reviewDockReview(id){
 if(!id||reviewDockDismissed.has(id))return null;
 const at=id.lastIndexOf(':'),run=state.runs.find(r=>r.id===id.slice(0,at)),x=run?.reviewResults?.reviews?.find(v=>String(v.number)===id.slice(at+1));
 if(!(x?.comment||x?.outsideArea)||x.posted||run.status==='running')return null;
 const url=run.reviewUrls?.find(u=>u.endsWith(`/${x.number}`)),newer=state.runs.some(r=>r.reviewUrls?.includes(url)&&String(r.startedAt)>String(run.startedAt));
 return newer?null:{run,x,url};
}
function reviewDock(id=reviewDockId){
 const hit=reviewDockReview(id);if(!hit)return '';
 const {run,x,url}=hit,rec=reviewRec(x),ok=rec==='approve',stale=reviewStale(url,x.head);
 if(stale){const b=reviewBlocker(),why=b?.long||'';
  return `<div class="action-dock review-dock" role="toolbar" aria-label="Review #${esc(x.number)} again">
  <div class="dock-count" title="${esc(staleText(stale,x.head))}"><strong>#${esc(x.number)}</strong><span>${stale.by?`@${esc(stale.by)} pushed ${esc(stale.now.slice(0,7))}`:'Code changed'}</span></div>
  <div class="dock-actions"><span ${why?`title="${esc(why)}"`:''}><button class="dock-action primary" data-do="reviewRequested" data-url="${esc(url)}" ${why?'disabled':''}>${icon('refresh')}<span>${why?`Review again · ${esc(b.short)}`:'Review again'}</span></button></span></div>
  <button class="link-button dock-close" data-do="dismissReviewDock" data-id="${esc(id)}" aria-label="Dismiss">${icon('x')}</button>
 </div>`;}
 const post=(event,tone,label,extra='')=>`<button class="dock-action ${tone}" data-do="postReview" data-event="${event}" data-rec="${esc(rec)}" data-run="${esc(run.id)}" data-number="${esc(x.number)}"${extra}>${icon(REVIEW_EVENT[event].icon)}<span>${label}</span></button>`;
 /* The agent's recommendation is offered first; leaving a PR unapproved is a comment, not a request for changes. When the
    code passed and only an approval-rule gate held it back, the maintainer may approve anyway. The post window edits the text. */
 const want=rec==='approve'?'APPROVE':rec==='request-changes'?'REQUEST_CHANGES':'COMMENT',tone=want==='COMMENT'?'amber':REVIEW_EVENT[want].tone;
 const anyway=want==='COMMENT'&&x.held&&!x.outsideArea&&!contradictions(x,{event:'APPROVE'}).some(c=>['approve-open','approve-defect'].includes(c.id));
 const actions=post(want,tone,REVIEW_EVENT[want].button)+(anyway?post('APPROVE','success','Approve anyway',' data-anyway="1" title="The code passed review. Approve past the approval-rule gate the review held on, naming what must still be green before merge."'):'');
 return `<div class="action-dock review-dock" role="toolbar" aria-label="Post the review of #${esc(x.number)}">
  <div class="dock-count is-${ok?'emerald':rec==='request-changes'?'ruby':'topaz'}" ${x.outsideArea?'title="Outside your area: no action needed. Post only if you want to."':''}><strong>#${esc(x.number)}</strong><span>${esc(verdictWord(x))}${x.outsideArea?' · optional':''}</span></div>
  <div class="dock-actions">${actions}${reviewBlocker()?'':`<button class="dock-action" data-do="reviewRequested" data-manual="1" data-url="${esc(hit.url)}" title="Review this PR again with the current review rules. Nothing is posted until you choose to.">${icon('refresh')}<span>Review again</span></button>`}</div>
  <button class="link-button dock-close" data-do="dismissReviewDock" data-id="${esc(id)}" aria-label="Dismiss">${icon('x')}</button>
 </div>`;
}
function rjDockAt(e,step){
 if(e.frames[step][0]<RJ_DECISION||reviewDockId===e.id||!reviewDockReview(e.id))return;
 reviewDockId=e.id;document.querySelector('.review-dock')?.remove();
 document.getElementById('workspace-panel')?.insertAdjacentHTML('beforeend',reviewDock());
}
// The project's own approval rule decides the verdict; the rest of the journey is advice.
const POLICY_TONE={passed:'green',failed:'red',pending:'purple','not-applicable':'muted'};
function reviewPolicy(x){
 if(!x.policy?.gates?.length)return '';
 return `<div class="review-policy"><p class="review-policy-head">Decided by ${esc(x.policy.source||"the project's approval rule")}. Other stations are advice and never block approval.</p><ul>${x.policy.gates.map(g=>`<li>${badge(g.state==='not-applicable'?'not applicable':g.state,POLICY_TONE[g.state])}<strong>${esc(g.name)}</strong>${g.detail?` <span class="muted">${esc(g.detail)}</span>`:''}${g.note?` <em class="muted">Warp Speed: ${esc(g.note)}</em>`:''}</li>`).join('')}</ul></div>`;
}
const ASK_TONE={addressed:'green',passed:'green',open:'red',failed:'red',stale:'purple',pending:'purple','not-run':'purple','env-blocked':'purple','none-recommended':'muted','not-applicable':'muted'};
const readyBadge=s=>badge(s.replace(/-/g,' '),ASK_TONE[s]);
function reviewReadiness(x){
 const r=x.readiness;if(!r)return '';
 const a=r.advisor,e=r.e2e,done=a?a.items.filter(i=>i.state==='addressed').length:0,counted=a?a.items.filter(i=>i.state!=='not-applicable').length:0;
 const adv=a?`<li>${readyBadge(a.state)}<strong>Advisor feedback</strong> <span class="muted">${a.state==='stale'?`Latest Advisor result is for ${esc(a.head?.slice(0,7)||'an older head')}, not this head.`:counted?`${done} of ${counted} addressed${a.head?` · evaluated ${esc(a.head.slice(0,7))}`:''}`:a.state==='not-applicable'?'The Advisor does not run on this base.':'No items raised.'}</span>${a.items.length?`<ul>${a.items.map(i=>`<li>${readyBadge(i.state)}${esc(i.title)}${i.evidence?` <span class="muted">${esc(i.evidence)}</span>`:''}</li>`).join('')}</ul>`:''}</li>`:'';
 const e2e=e?`<li>${readyBadge(e.state)}<strong>Recommended E2E</strong>${e.items.length?`<ul>${e.items.map(i=>`<li>${readyBadge(i.applies?i.state:'not-applicable')}${esc(i.name)} <span class="muted">${esc(i.recommendedBy)}${i.head?` · ${esc(i.head.slice(0,7))}`:''}${i.evidence?` · ${/^https:\/\//.test(i.evidence)?`<a href="${esc(i.evidence)}" target="_blank" rel="noopener noreferrer">run</a>`:esc(i.evidence)}`:''}</span></li>`).join('')}</ul>`:' <span class="muted">None recommended for this change.</span>'}</li>`:'';
 return `<div class="review-policy review-readiness"><p class="review-policy-head">Readiness: has all Advisor feedback been addressed, and have the recommended E2E tests run and passed on this head?</p><ul>${adv}${e2e}</ul></div>`;
}
function reviewRunDetails(run,number){
 const res=run.reviewResults,running=run.status==='running',out=run.output||'';
 const row=x=>{const rec=reviewRec(x),key=`rc-${run.id}-${x.number}`;
  const act=x.posted?`<p class="review-posted">${icon('check')}${x.posted.event==='APPROVE'?'Approved':'Commented'} on GitHub ${esc(relative(x.posted.at))} · <a href="${esc(x.posted.url)}" target="_blank" rel="noopener noreferrer">View review</a></p>`:'';
  const findings=String(x.comment||'').match(/^\s*(?:\d+\.\s*\[[^\]]+\]|(?:issue|suggestion|question|chore|nitpick|todo)\s*\([^)]*\)\s*:)/gim)||[],blocking=findings.filter(f=>/(?<!non-)blocking/i.test(f)).length;
  const recLabel={approve:'Approve','request-changes':'Request changes',comment:'Comment'}[rec]||'Comment';
  const recTone=rec==='approve'?'emerald':rec==='request-changes'?'ruby':'topaz';
  const recCard=`<div class="review-rec tone-${recTone}"><span class="review-rec-head">${icon(rec==='approve'?'check':rec==='request-changes'?'alert':'message')}<strong>Recommendation: ${recLabel}</strong>${findings.length?`<small>${blocking?`${plural(blocking,'blocking finding')}`:''}${blocking&&findings.length>blocking?' · ':''}${findings.length>blocking?plural(findings.length-blocking,blocking?'other':'finding'):''}</small>`:''}</span><p>${esc(x.summary)}</p>${reviewPolicy(x)}${reviewReadiness(x)}</div>`;
  return `<div class="review-detail">${recCard}${x.comment||!x.posted?`<details class="review-comment" data-key="${esc(key)}" ${isOpen(key)?'open':''}><summary>${x.posted?'Posted comment':x.comment?'Proposed comment · edit before posting':'No comment drafted · write one to post'}</summary><textarea id="${esc(key)}" rows="6" ${x.posted?'readonly':''} ${x.comment?'':'placeholder="The review drafted no comment. Write one here, or click Review again for a fresh draft."'} data-review-edit aria-label="Review comment for #${esc(x.number)}">${esc(x.posted?x.comment:reviewEdits.get(key)??reviewDraft(x))}</textarea><button class="button ghost small" data-do="copyReview" data-run="${esc(run.id)}" data-number="${esc(x.number)}">${icon('copy')}Copy</button>${reviewInlinePreview(x)}</details>`:''}${act}</div>`;};
 const mine=res?.reviews?.find(x=>Number(x.number)===Number(number));
 const results=res?(mine?row(mine):`<p class="issue-result-summary">${esc(res.summary)}</p>`):'';
 const said=out.split(/\n(?=\[WARPSPEED_STAGE:)/).filter(t=>/^\[WARPSPEED_STAGE:/.test(t)).map(t=>stripStage(t)).filter(Boolean);
 const report=running||!res?`<section class="issue-report"><h4>Agent report</h4>${said.length?said.map(t=>`<p>${esc(t)}</p>`).join(''):`<p class="muted">${running?'Waiting for the agent’s first update…':'The agent did not write a report.'}</p>`}</section>`:'';
 const log=out||running?`<details class="report issue-agent-log" data-key="rlog-${esc(run.id)}" ${isOpen('rlog-'+run.id)?'open':''}><summary>Agent log</summary><pre class="issue-live-log">${esc(out||'Waiting for activity…')}</pre></details>`:'';
 return `${run.error?`<p class="error-text">${esc(run.error)}</p>`:''}${results}${report}${log}${run.diagnostics?`<details class="report" data-key="rdiag-${esc(run.id)}" ${isOpen('rdiag-'+run.id)?'open':''}><summary>Diagnostics</summary><pre class="log">${esc(run.diagnostics)}</pre></details>`:''}`;
}

/* All projects: one action across the queue */
const BATCH_ACTIONS={prs:['repair','learn'],issues:['topup','launch','train']};
const openPRCount=p=>state.prs.filter(r=>inProject(r,p)&&r.state==='OPEN').length;
const freeSlots=p=>Math.max(0,(p.contributionLimit||1)-slotsUsed(p));
function batchSkip(p,command){return p.contributionPaused&&command!=='status'?'Paused':['launch','train','topup'].includes(command)&&p.repairOnly?'Repair only':['launch','train','topup'].includes(command)&&projectHealth(p,state.prs)?.kind==='stale'?'Stale':command==='topup'&&!freeSlots(p)?'Full':'';}
function allProjectsWorkspace(){
 ui.tab=allWorkspaceTab(ui.tab);
 const eligible=state.projects.filter(p=>p.queueTracked!==false);
 const header=`<header class="ws-header"><div class="ws-identity"><span class="ws-all-icon">${icon('layers')}</span><div><h1>All projects</h1><p>Tick projects to run one action across them, or open a project to work PR by PR.</p></div></div><div class="ws-header-actions">${apiBudget()}${projectSelect('scope-select')}</div></header>`;
 const tabs=workspaceTabs(state.prs.filter(p=>p.state==='OPEN'&&eligible.some(e=>inProject(p,e))).length);
 if(ui.tab==='assigned')return {header,tabs,body:assignedWorkspace()};
 if(ui.tab==='live')return {header,tabs,body:liveWorkspace()};
 if(ui.tab==='receipt')return {header,tabs,body:receiptWorkspace()};
 const actions=BATCH_ACTIONS[ui.tab],d=ui.batch;
 const since=workspaceWeekStart();
 const batch=(state.batches||[]).find(b=>actions.includes(b.command)&&(b.status==='running'||Date.parse(b.finishedAt||b.startedAt)>=since)),running=batch?.status==='running';
 const chosen=eligible.filter(p=>d.ids.has(p.id)),all=eligible.length&&chosen.length===eligible.length;
 const body=`<section class="panel"><header class="panel-head"><h3>${batch?`${ACTIONS[batch.command]?.label} · ${esc(exactTime(batch.startedAt))}`:'Projects'}</h3>${batch?badge(runStatus(batch.status)[0],runStatus(batch.status)[1]):''}<span class="toolbar-spacer"></span>${running?`<button type="button" class="button ghost small" data-do="stopBatch" data-id="${esc(batch.id)}">${icon('stop')}Stop all</button>`:batch?'<button class="link-button" data-do="nav" data-page="activity">All runs in Activity '+icon('arrow')+'</button>':''}${!chosen.length&&eligible.length?`<span class="hint select-hint">${icon('check')}Tick projects to ${ui.tab==='prs'?'repair, reload or learn from':'launch or train'} them</span>`:''}</header>
 <div class="table-scroll"><table class="data-table project-table"><thead><tr><th class="col-check"><input type="checkbox" id="select-all-projects" data-change="batchAll" aria-label="Select all projects" ${all?'checked':''} ${eligible.length?'':'disabled'} data-partial="${Boolean(chosen.length&&!all)}"></th><th>Project</th><th>Open / limit</th><th>Status</th><th>Result</th></tr></thead><tbody>${eligible.map(p=>batchRow(p,batch,{...d,command:actions[ui.tab==='prs'?1:0]})).join('')}</tbody></table></div></section>
 `;
 return {header,tabs,body,dock:batchDock(chosen,actions)};
}
function batchDock(chosen,actions,primary=actions[ui.tab==='prs'?1:0],extra=''){
 if(!chosen.length)return '';
 const busy=isBusy();
 return `<div class="action-dock" role="toolbar" aria-label="Actions for selected projects">
  <div class="dock-count"><strong>${chosen.length}</strong><span>${chosen.length===1?'project':'projects'}</span><button class="link-button" data-do="batchClear">Clear</button></div>
  <div class="dock-actions">${actions.map(a=>{const runnable=chosen.filter(p=>!batchSkip(p,a)).length,why=busy?'An agent is running':!runnable?`Every selected project is skipped for ${ACTIONS[a].label}`:'';return `<button class="dock-action ${a===primary?'primary':''}" data-do="batchAction" data-action="${a}" ${why?'disabled':''} title="${esc(why||ACTIONS[a].desc)}">${icon(ACTIONS[a].icon)}<span>${ACTIONS[a].label}</span></button>`;}).join('')}${extra}</div>
 </div>`;
}
function batchDialog(action){
 const d=ui.batch;d.command=action;
 const chosen=state.projects.filter(p=>p.queueTracked!==false&&d.ids.has(p.id)),runnable=chosen.filter(p=>!batchSkip(p,action)),meta=ACTIONS[action],writes=['repair','goal','launch','train','topup'].includes(action);
 openModal(`<form id="batch-form" class="dialog-form">
  <header class="dialog-head"><span class="dialog-icon">${icon(meta.icon)}</span><div><h2 id="dialog-title">${meta.label}</h2><p>${esc(action==='status'?'Refresh PRs, checks and reviews. Read-only.':action==='repair'?'Fix existing PRs and validate the repairs. No new PRs.':action==='learn'?'Study PR outcomes and improve project guidance.':meta.desc)}</p></div></header>
  <div class="dialog-cols"><div class="dialog-col">
   <section class="dialog-section"><h3>${plural(runnable.length,'project')}, ${action==='topup'?'triaged ':''}one at a time</h3>
    <ol class="picked-list">${chosen.map(p=>{const skip=batchSkip(p,action);return `<li class="${skip?'excluded':''}"><span class="title">${esc(p.name)}</span>${skip?`<span class="tag tone-muted">${esc(skip)} · skipped</span>`:action==='topup'?`<span class="tag tone-emerald">${plural(freeSlots(p),'free slot')}</span>`:''}</li>`;}).join('')}</ol>
   </section>
  </div><div class="dialog-col">
   ${writes?`<section class="dialog-section"><h3>Permissions</h3>
    ${action==='topup'?'<p class="hint">Each project is triaged first. Its top available issues, up to its free slots, then launch straight away, one agent per issue and at most '+maxAgents()+' agents at once. There is no research pause.</p>':''}${switchRow('publish',d.publish,action==='repair'?'Push verified repairs':action==='topup'?'Push changes and publish the new PRs':'Push changes and publish eligible PRs','Off: everything stays local. Project limits and pauses always apply.')}
    ${action==='launch'?`<fieldset class="dialog-section"><legend class="field-label">New PRs per project</legend><label class="radio-row"><input type="radio" name="next" value="true" ${d.next?'checked':''}> At most one</label><label class="radio-row"><input type="radio" name="next" value="false" ${d.next?'':'checked'}> Fill available slots</label></fieldset>`:''}
   </section>`:`<p class="safe-note">${icon('shield')}Read-only. Nothing in the repository or on GitHub changes.</p>`}
  </div></div>
  ${agentLine()}
  <footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit" ${isBusy()||!runnable.length?'disabled':''}>${icon('play')}Run ${meta.label} on ${plural(runnable.length,'project')}</button></footer>
 </form>`,{kind:'wide',label:'dialog-title'});
}
function batchRow(p,batch,d){
 const item=batch?.projects.find(x=>x.projectId===p.id),run=item?.runId&&state.runs.find(r=>r.id===item.runId),key=(batch?.id||'')+p.id,expanded=expandedBatchRows.has(key);
 const skip=batchSkip(p,d.command),included=d.ids.has(p.id);
 const open=state.prs.filter(r=>inProject(r,p)&&r.state==='OPEN');
 const [label,tone]=item?runStatus(item.status):['',''];
 return `<tr class="${included?'selected':''}"><td class="col-check"><input type="checkbox" data-change="batchProject" value="${esc(p.id)}" ${included?'checked':''} aria-label="Include ${esc(p.name)}"></td>
  <td><button class="project-link" data-do="openProject" data-id="${esc(p.id)}">${projectLogo(p,'sm')}<span><strong>${esc(p.name)}</strong><small>${esc(p.repo)}</small></span></button>${reviewRequestsFor(p).length?`<span class="tag tone-topaz" title="Open PRs asking for your review">${icon('eye')}${plural(reviewRequestsFor(p).length,'review request')}</span>`:''}${skip?`<span class="tag tone-muted" title="Skipped for ${esc(ACTIONS[d.command].label)}">${esc(skip)} · skipped</span>`:''}</td>
  <td>${p.observedAt?open.length:'-'}${p.contributionLimit?` / ${p.contributionLimit}`:''}${p.contributionLimit&&slotsUsed(p)>=p.contributionLimit?' <span class="tag tone-topaz">Full</span>':''}</td>
  <td>${item?`<span class="batch-status">${badge(label,tone)}${['running','queued'].includes(item.status)?`<button class="button amber compact" data-do="stopBatch" data-id="${esc(batch.id)}" data-project="${esc(p.id)}">Stop</button>`:''}</span>`:'<span class="muted">-</span>'}</td>
  <td class="result-cell">${item?`<span>${esc(item.reason||(item.status==='completed'?'Finished · see report':item.status==='running'?run?.phase||'Preparing…':item.status==='queued'?'Waiting to start':'-'))}</span>${item.runId||item.reason?`<button class="link-button" data-do="toggleBatchRow" data-id="${esc(key)}" aria-expanded="${expanded}">${expanded?'Hide':'Details'}</button>`:''}`:'<span class="muted">-</span>'}</td></tr>
  ${expanded?`<tr class="expanded-row"><td colspan="5">${run?runBody(run):`<p class="hint">${esc(item?.reason||'No project activity recorded yet.')}</p>`}</td></tr>`:''}`;
}

/* ───────────────────────── Pull requests ───────────────────────── */

function prsPage(){
 if(!loaded)return loadingBlock('Loading pull requests…');
 const p=project();
 const scoped=state.prs.filter(pr=>(p?inProject(pr,p):projectOf(pr)));
 const open=scoped.filter(pr=>pr.state==='OPEN'),merged=scoped.filter(landed),unmerged=scoped.filter(pr=>pr.state==='CLOSED'&&!landed(pr));
 let rows=ui.prState==='merged'?merged:ui.prState==='unmerged'?unmerged:open;
 const quietView=ui.prState==='open'&&ui.prQuiet,quiet=open.filter(pr=>unanswered(pr));
 if(ui.prState==='open'&&ui.prNeedsYou)rows=rows.filter(needsYou);
 if(quietView)rows=quiet;
 const q=ui.prQuery.toLowerCase();
 if(q)rows=rows.filter(pr=>`${pr.title} ${pr.number} ${pr.repo} ${projectNameByRepo(pr.repo)}`.toLowerCase().includes(q));
 rows=[...rows].sort(quietView?(a,b)=>String(a.createdAt||a.updatedAt||'').localeCompare(String(b.createdAt||b.updatedAt||'')):ui.prState==='open'?(a,b)=>Number(needsYou(b))-Number(needsYou(a))||byUpdated(a,b):(a,b)=>String(b.mergedAt||b.updatedAt||'').localeCompare(String(a.mergedAt||a.updatedAt||'')));
 const shown=rows.slice(0,ui.prLimit);
 return `${pageHeader('Pull requests',p?`Your PRs in <strong>${esc(p.name)}</strong>.`:'Every PR you’ve authored across your projects.',`<button class="button ghost" data-do="trackPR">${icon('plus')}Track a PR</button>`)}
 <div class="toolbar">
  ${segmented('prState',[['open','Open',open.length],['merged','Merged',merged.length||''],['unmerged','Closed · not merged',unmerged.length||'']],ui.prState)}
  ${ui.prState==='open'?`<button class="chip ${ui.prNeedsYou?'on':''}" data-do="toggleNeedsYou" aria-pressed="${ui.prNeedsYou}">${gemDot('amber')}Needs you <span class="count">${open.filter(needsYou).length}</span></button><button class="chip ${ui.prQuiet?'on':''}" data-do="toggleQuiet" aria-pressed="${ui.prQuiet}" title="Open at least ${STALE_DAYS} days, with no comment or review from anyone else, people or bots, in the last ${STALE_DAYS} days. Oldest first.">${gemDot('muted')}Quiet ${STALE_DAYS}+ days <span class="count">${quiet.length}</span></button>`:''}
  <span class="toolbar-spacer"></span>
  ${projectSelect('prs-project')}
  <label class="search">${icon('search')}<input id="pr-search" data-input="prQuery" placeholder="Search title or number…" value="${esc(ui.prQuery)}" aria-label="Search pull requests"><kbd>/</kbd></label>
 </div>
 ${ui.historyLoading?`<p class="hint pad">${icon('refresh','spin')}Loading closed PR history from GitHub…</p>`:''}
 ${ui.historyError?`<p class="error-text pad" role="alert">${esc(ui.historyError)}</p>`:''}
 ${p?.historyIncomplete&&ui.prState!=='open'?'<p class="hint pad">Showing the most recent 1,000 closed PRs.</p>':''}
 ${ui.prState==='open'?prQueueStrip():''}
 <section class="panel">${quietView?quietBar(shown):ui.prState==='open'?bulkBar(shown):''}<div class="pr-table" role="list">${shown.map(prsRow).join('')||emptyState(q?'search':'pr',q?'No matching pull requests':ui.historyLoading?'Loading…':ui.prState==='open'?(quietView?`Every open PR had activity in the last ${STALE_DAYS} days`:ui.prNeedsYou?'Nothing needs you':'No open pull requests'):'Nothing here yet',q?'Try a different title or PR number.':ui.prState==='open'?'Nice. Everything is moving on its own.':'Closed PRs load from GitHub when you open this view.')}</div>
 ${rows.length>ui.prLimit?`<button class="load-more" data-do="morePRs">Show more · ${ui.prLimit} of ${rows.length}</button>`:''}</section>
 <p class="footnote">GitHub observations of PRs authored by ${esc(connections.github?.login||'you')}. A status is not a complete review.</p>`;
}
function prsRow(pr){
 const p=projectOf(pr),st=pr.acceptance?{label:'Credited upstream',tone:'green'}:currentPRStatus(pr),next=prNext(pr),mine=next.owner==='You';
 if(pr.state!=='OPEN')return prsLine(pr,p,st,next,mine,'role="listitem"');
 if(ui.prQuiet){const busy=pr.watch||next.running||queuedItem(pr.id),chosen=!busy&&ui.bulkPRs.includes(pr.id);
  return `<div class="pr-line-row ${chosen?'selected':''}" role="listitem"><label class="row-check" title="${busy?'An agent is on it or it is queued for one':'Close this PR'}"><input type="checkbox" data-change="bulkPR" value="${esc(pr.id)}" ${chosen?'checked':''} ${busy?'disabled':''} aria-label="Select PR #${pr.number}"></label>${prsLine(pr,p,st,next,mine,'')}</div>`;}
 const step=bulkStep(pr,next),chosen=step&&ui.bulkPRs.includes(pr.id),queued=queuedItem(pr.id);
 return `<div class="pr-line-row ${chosen?'selected':''}" role="listitem"><label class="row-check" title="${esc(step?{close:'Close with the comment the last run drafted',ask:'Post the suggested comment asking for review',fix:'Repair this PR'}[step.kind]:`Nothing to start here: ${next.label}`)}"><input type="checkbox" data-change="bulkPR" value="${esc(pr.id)}" ${chosen?'checked':''} ${step?'':'disabled'} aria-label="Select PR #${pr.number}"></label>${prsLine(pr,p,st,next,mine,'',queued)}</div>`;
}
function prsLine(pr,p,st,next,mine,attrs,queued=null){
 return `<button class="pr-line ${mine?'mine':''}" ${attrs} data-do="prDetail" data-id="${esc(pr.id)}">
  ${p?projectLogo(p,'sm'):'<span class="logo logo-sm"></span>'}
  <span class="pr-line-main"><strong>${esc(pr.title)}</strong><small>${esc(p?.name||pr.repo)} · #${pr.number} · ${pr.state==='OPEN'&&ui.prQuiet&&pr.createdAt?`opened ${relative(pr.createdAt)}, quiet ${STALE_DAYS}+ days`:pr.state==='OPEN'?`checked ${relative(pr.observedAt)}`:pr.mergedAt?`merged ${relative(pr.mergedAt)}`:`updated ${relative(pr.updatedAt)}`}</small></span>
  <span class="pr-line-signals">${queued?`<span class="tag tone-sapphire">${icon('cycle')}Queued: ${esc(BULK_WHAT[queued.command]||ACTIONS[queued.command]?.label||queued.command)}</span>`:''}${badge(st.label,st.tone)}${pr.state==='OPEN'?ciBadge(pr):''}</span>
  ${pr.state==='OPEN'?`<span class="pr-line-next ${mine?'mine':''}"><small>${nextLabel(next)}</small>${esc(next.label)}</span>`:`<span class="pr-line-next"><small>Change</small><span class="diffstat"><b class="add">+${pr.additions||0}</b> <b class="del">−${pr.deletions||0}</b></span></span>`}
  ${icon('right','row-chevron')}
 </button>`;
}
/* Across projects, ticked PRs get the step their next action calls for: Repair or Goal for a fix that is yours, a close
   for one the last run said to close, or the suggested comment asking for review. PRs with none of these cannot be
   ticked. One agent per PR runs fixes side by side; one agent in sequence takes the PRs one at a time, in order. */
const queuedItem=id=>state.prQueue?.items?.find(i=>i.prId===id&&i.status==='queued')||null;
function bulkChosen(){
 const chosen=ui.bulkPRs.map(id=>state.prs.find(p=>p.id===id)).filter(Boolean).map(pr=>({pr,step:bulkStep(pr,prNext(pr))})).filter(x=>x.step);
 return {fix:chosen.filter(x=>x.step.kind==='fix'),close:chosen.filter(x=>x.step.kind==='close'),ask:chosen.filter(x=>x.step.kind==='ask'),all:chosen};
}
function bulkBar(shown){
 const open=shown.filter(pr=>pr.state==='OPEN'&&!queuedItem(pr.id)&&bulkStep(pr,prNext(pr)));
 const {fix,close,ask,all}=bulkChosen();
 const allChosen=open.length&&open.every(pr=>ui.bulkPRs.includes(pr.id)),someChosen=open.some(pr=>ui.bulkPRs.includes(pr.id));
 const counts=[fix.length?`${fix.length} to fix`:'',close.length?`${close.length} to close`:'',ask.length?`${ask.length} to ask for review`:''].filter(Boolean).join(', ');
 return `<div class="list-toolbar bulk-bar">
  <label class="check-all"><input type="checkbox" id="select-all-bulk" data-change="bulkAll" aria-label="Select every shown PR that has a command" ${allChosen?'checked':''} ${open.length?'':'disabled'} data-partial="${Boolean(someChosen&&!allChosen)}"></label>
  ${all.length?`<strong class="bulk-count">${all.length} selected</strong><span class="hint">${esc(counts)}</span>
   <span class="bulk-fix"><small>Agents</small>${segmented('bulkMode',[['parallel','One per PR'],['serial','One in sequence']],ui.bulkMode)}</span>
   <span class="toolbar-spacer"></span>
   <button class="button ghost small" data-do="bulkClear">Clear</button>
   <button class="button primary small" data-do="bulkStart">${icon('zap')}Start</button>`
  :`<span class="hint select-hint">${icon('check')}Tick PRs to repair, close or ask for review across projects. Each gets the step it needs.</span><span class="toolbar-spacer"></span>${SHOT_BUTTON}`}
 </div>`;
}
function quietChosen(){return ui.bulkPRs.map(id=>state.prs.find(p=>p.id===id)).filter(pr=>pr&&unanswered(pr)&&!pr.watch&&!prNext(pr).running&&!queuedItem(pr.id));}
function quietBar(shown){
 const open=shown.filter(pr=>!pr.watch&&!prNext(pr).running&&!queuedItem(pr.id)),chosen=quietChosen();
 const allChosen=open.length&&open.every(pr=>ui.bulkPRs.includes(pr.id)),someChosen=open.some(pr=>ui.bulkPRs.includes(pr.id));
 return `<div class="list-toolbar bulk-bar">
  <label class="check-all"><input type="checkbox" id="select-all-bulk" data-change="bulkAll" aria-label="Select every shown PR" ${allChosen?'checked':''} ${open.length?'':'disabled'} data-partial="${Boolean(someChosen&&!allChosen)}"></label>
  ${chosen.length?`<strong class="bulk-count">${chosen.length} selected</strong><span class="toolbar-spacer"></span>
   <button class="button ghost small" data-do="bulkClear">Clear</button>
   <button class="button danger small" data-do="closeQuiet">${icon('x')}Close ${plural(chosen.length,'PR')}</button>`
  :`<span class="hint select-hint">${icon('check')}No comment or review from anyone else, people or bots, in ${STALE_DAYS} days. Tick the ones to close.</span>`}
 </div>`;
}
const QUIET_CLOSE="Thanks for maintaining this project. I've kept this PR rebased and up to date, but it hasn't found a reviewer yet, so I'm closing it to keep your queue tidy. Happy to reopen and rebase anytime if it's still useful.";
function closeQuietDialog(){
 const chosen=quietChosen();if(!chosen.length)return;
 openModal(`<form id="quiet-close-form" class="dialog-form"><header class="dialog-head"><span class="dialog-icon">${icon('x')}</span><div><h2 id="dialog-title">Close ${plural(chosen.length,'PR')}</h2><p>Each PR is reloaded from GitHub first. One with new activity, or that an agent is working on, stays open.</p></div></header>
  <ul class="bulk-list">${chosen.map(pr=>`<li><span>${esc(projectNameByRepo(pr.repo)||pr.repo)} #${pr.number}</span><span class="bulk-what">Close</span><small>${esc(pr.title)}</small>${effortSummary(pr)?`<small class="effort-line">${esc(effortSummary(pr))}</small>`:''}</li>`).join('')}</ul>
  <section class="dialog-section"><label class="field-label" for="quiet-comment">Closing comment <small>posted as you on each PR · edit it, or clear it to close without one</small></label><textarea class="field" id="quiet-comment" name="comment" rows="3" maxlength="2000" placeholder="Leave empty to close without a comment.">${esc(QUIET_CLOSE)}</textarea>${switchRow('summary',true,'Add the effort on each PR','Adds the line shown under each PR, rebuilt from GitHub when it closes, so others can see the work that went in. Only with a comment.')}</section>
  <p class="error-text" role="alert" data-form-error></p>
  <footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button danger" type="submit">${icon('x')}Close ${plural(chosen.length,'PR')}</button></footer></form>`,{label:'dialog-title'});
}
// A PR the queue could not start says why in plain words, with the one action that fixes it.
const NOT_PROJECT=/^(.+?) (?:is|are) not a Warp Speed project yet\./;
function missedRow(i){
 const missing=NOT_PROJECT.exec(i.reason||'')?.[1],what=ACTIONS[i.command]?.label||i.command||'Run';
 const action=missing?`<button class="button ghost small" data-do="discoverAdd" data-url="https://github.com/${esc(missing.split(', ')[0])}">${icon('plus')}Add ${esc(missing.split(', ')[0])}</button>`
  :`<button class="button ghost small" data-do="queueRetry" data-pr="${esc(i.prId)}" data-command="${esc(i.command||'')}" data-publish="${i.publish?'1':''}" data-full="${i.fullAccess?'1':''}">${icon('refresh')}Run ${esc(what)} again</button>`;
 const why=/^Bootstrap each PR repository first\.?$/.test(i.reason||'')?'Warp Speed did not match this PR to its project. Fixed; run it again.':i.reason||'It did not start.';
 return `<li><strong>${esc(projectNameByRepo(i.repo)||i.repo||'')} #${i.number}</strong> <span>${esc(what)}: ${esc(why)}</span> ${action}</li>`;
}
// The batch's combined report once every PR in it has ended: one line for all, then each outcome with why.
function batchReport(q){
 const r=q.report,link=i=>i.prId&&state.prs.some(p=>p.id===i.prId)?`<button class="link-button" data-do="prDetail" data-id="${esc(i.prId)}">#${esc(i.number)}</button>`:`#${esc(i.number)}`;
 const facts=[plural(r.rounds,'repair round'),r.usd!=null?`about ${usd(r.usd)}`:'',r.endedAt?`finished ${relative(r.endedAt)}`:''].filter(Boolean).join(' · ');
 return `<section class="batch-report panel" aria-label="PR batch report"><header class="row-between"><div><strong>${esc(r.summary)}</strong><small>${esc(facts)}</small></div><span class="toolbar"><a class="button ghost small" href="/api/pr-queue/report.txt" download>${icon('download')}Report .txt</a><button class="button ghost small" data-do="bulkDismiss">Dismiss</button></span></header>
  <div class="batch-groups">${r.groups.map(g=>`<details class="batch-group is-${esc(g.tone)}"${['ready','merged','repaired','closed','asked'].includes(g.key)?'':' open'}><summary>${gemDot(g.tone)}<b>${g.items.length}</b> ${esc(g.label)}</summary><ul>${g.items.map(i=>`<li>${esc(projectNameByRepo(i.repo))} ${link(i)}${i.reason?` <span>${esc(i.reason)}</span>`:''}${i.rounds?` <small>${plural(i.rounds,'round')}</small>`:''}</li>`).join('')}</ul></details>`).join('')}</div></section>`;
}
function prQueueStrip(){
 const q=state.prQueue,items=q?.items||[],waiting=items.filter(i=>i.status==='queued');
 if(q?.report?.done&&ui.queueSeen!==q.id&&items.some(i=>i.runId))return batchReport(q);
 const started=items.filter(i=>i.status==='started'&&state.runs.find(r=>r.id===i.runId)?.status==='running');
 const missed=items.filter(i=>['failed','skipped'].includes(i.status)),posted=items.filter(i=>i.status==='done'&&!i.runId);
 if(!waiting.length&&!started.length&&(!missed.length&&!posted.length||ui.queueSeen===q.id))return '';
 const list=xs=>xs.map(i=>`#${i.number}`).join(', '),busy=waiting.length||started.length;
 const head=q.serial?`One agent in sequence${started.length?` · on ${list(started)}`:''}`:started.length?`${plural(started.length,'agent')} running`:'Queue';
 return `<div class="queue-strip panel" role="status">
  ${icon(busy?'cycle':'check',busy?'spin':'')}
  <span><strong>${esc(head)}</strong>${q.report&&!q.report.done&&items.length>1?` · ${esc(q.report.summary)}`:''}${waiting.length?` · ${waiting.length} ${q.serial?'next':'waiting for a free agent'}: ${esc(list(waiting))}`:''}${posted.length?` · commented on ${esc(list(posted))}`:''}${missed.length?` · <span class="error-text">${missed.length} not done</span>`:''}</span>
  <span class="toolbar-spacer"></span>
  ${missed.length?`<ul class="queue-missed">${missed.map(missedRow).join('')}</ul>`:''}
  ${waiting.length?`<button class="button ghost small" data-do="bulkStopQueue">${icon('stop')}Stop waiting</button>`:busy?'':`<button class="button ghost small" data-do="bulkDismiss">Dismiss</button>`}
 </div>`;
}
const BULK_WHAT={close:'Close with comment',ask:'Ask for review'};
function bulkDialog(){
 const {fix,close,ask,all}=bulkChosen();if(!all.length)return;
 const serial=ui.bulkMode==='serial',label=ACTIONS[ui.bulkFix].label,comments=[...close,...ask];
 const row=({pr,step},i)=>{const p=projectOf(pr);return `<li><span>${serial?`<b class="bulk-step">${i+1}</b>`:''}${esc(p?.name||pr.repo)} #${pr.number}</span><span class="bulk-what">${esc(BULK_WHAT[step.kind]||label)}</span><small>${esc(step.kind==='fix'?prNext(pr).label:step.ask.title)}</small></li>`;};
 const how=serial?`One agent takes these in order. Each ${esc(label)} finishes before the next step starts.`
  :`${fix.length?`${esc(label)} runs one agent per PR, up to ${maxAgents()} at once; the rest wait their turn on this page.`:''}${comments.length?' Comments post right away.':''}`;
 openModal(`<form id="bulk-form" class="dialog-form"><header class="dialog-head"><span class="dialog-icon">${icon('zap')}</span><div><h2 id="dialog-title">Start on ${plural(all.length,'PR')}</h2><p>${how} ${comments.length?'Each comment is posted as you, and is checked again when its turn comes.':''}</p></div></header>
  <ul class="bulk-list">${(serial?all:[...fix,...close,...ask]).map(row).join('')}</ul>
  ${comments.length?`<details class="advanced bulk-comments"><summary>Comments to post (${comments.length})</summary>${comments.map(({pr,step})=>`<p class="hint"><strong>#${pr.number}</strong> ${esc(step.ask.text)}</p>`).join('')}</details>`:''}
  ${fix.length?`<section class="dialog-section"><p class="hint">${icon('check')}Each Repair pushes its verified repairs and carries its PR to ready for review, taking a draft out of draft once every station is green where the project allows it.</p>${switchRow('fullAccess',true,'Run with full access','Turn on when tests need to see other processes, ports or services, or write files outside the checkout. The agent can then read and change anything your account can.')}</section>`:''}
  <p class="error-text" role="alert" data-form-error></p>
  <footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit">${icon('zap')}Start</button></footer></form>`,{label:'dialog-title'});
}
/* Recently closed shows the last week, and each Show last N weeks reaches one more week back. Each week is one small GitHub search. */
const dayKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function closedSince(weeks=ui.closedWeeks){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-7*weeks);return dayKey(d);}
const workspaceWeekStart=()=>Date.parse(closedSince(1)+'T00:00:00');
const shortDay=day=>new Date(day+'T00:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});
const closedAt=pr=>pr.closedAt||pr.mergedAt||pr.updatedAt||'';
const closedTried=new Set();
const closedLoaded=p=>Boolean(p?.historyFull||p?.historySince&&p.historySince<=closedSince());
async function loadClosedWeeks(force=false){
 const p=project();if(!p||ui.historyLoading||p.provider!=='github')return;
 const since=closedSince();if(!force&&closedLoaded(p))return;
 ui.historyLoading=true;ui.historyError='';render();
 try{await api(`/api/projects/${p.id}/history`,{since,until:force||!p.historySince?dayKey(new Date()):p.historySince});await load();}
 catch(e){ui.historyError=e.message;}
 finally{ui.historyLoading=false;render();}
}
async function loadHistory(force=false){
 if(ui.historyLoading)return;
 const p=project(),targets=(p?[p]:state.projects.filter(q=>q.provider==='github'&&q.observedAt)).filter(q=>force||!q.historyObservedAt);
 if(!targets.length)return;
 ui.historyLoading=true;ui.historyError='';render();
 try{for(const t of targets){if(t.provider!=='github')throw new Error('GitLab history is not connected.');await api(`/api/projects/${t.id}/history`,{});}await load();}
 catch(e){ui.historyError=e.message;}
 finally{ui.historyLoading=false;render();}
}

/* PR detail drawer */
function prDetail(id){
 const draw=()=>{
  const pr=state.prs.find(p=>p.id===id);if(!pr)return '<p>This PR is no longer available.</p>';
  const p=projectOf(pr),st=currentPRStatus(pr),next=prNext(pr),runs=state.runs.filter(r=>r.prId===pr.id),reviews=reviewActivity(pr),checks=projectChecks(pr),live=(r=>r?.status==='running'?r:null)(prRun(pr));
  const e=evidenceCache.get(id);
  return `<header class="drawer-head">${p?projectLogo(p,'md'):''}<div><small>${esc(p?.name||pr.repo)} · #${pr.number}</small><h2 id="dialog-title">${esc(pr.title)}</h2><div class="drawer-meta">${badge(pr.acceptance?'Credited upstream':st.label,pr.acceptance?'green':st.tone)}${pr.state==='OPEN'?ciBadge(pr):''}<code>${esc(pr.headRefOid?.slice(0,7)||'')}</code><span class="diffstat"><b class="add">+${pr.additions||0}</b> <b class="del">−${pr.deletions||0}</b></span><a href="${esc(pr.url)}" target="_blank" rel="noopener noreferrer">GitHub ${icon('external')}</a></div></div></header>
  <div class="next-step ${next.owner==='You'?'mine':''}"><small>${nextLabel(next)}</small><strong>${esc(next.label)}</strong><p>${esc(next.detail)}</p>${pr.state==='OPEN'&&p?`<button class="button ${next.action?'primary':'ghost'} small" data-do="workOnPR" data-id="${esc(pr.id)}">${icon('workspace')}Open in workspace</button>`:''}${pr.state==='OPEN'?`<button class="button ghost small" data-do="watchPR" data-id="${esc(pr.id)}" data-value="${pr.watch?'off':'on'}" title="${pr.watch?'Let Warp Speed suggest and run work on this PR again':'Another agent owns this PR: Warp Speed shows its checks and never runs, comments or pushes on it'}">${icon('eye')}${pr.watch?'Stop watching':'Watch only'}</button>`:''}</div>  ${live?runInstruments(live):''}

  ${pr.acceptance?`<div class="callout emerald">${icon('check')}<div><strong>Merged upstream · contribution credited</strong><p>${esc(pr.acceptance.reason)} The original PR is closed on GitHub.</p><a href="${esc(pr.acceptance.url)}" target="_blank" rel="noopener noreferrer">View evidence ${icon('external')}</a></div></div>`:''}
  ${pr.error?`<div class="callout topaz">${icon('alert')}<div><p>${esc(pr.error)}</p></div></div>`:''}
  ${pr.state==='OPEN'&&!pr.watch?decisionPanel(pr,p):''}
  ${pr.state==='OPEN'?readinessPanel(pr,readinessCache.get(id)):''}
  ${prHarness(pr)}
  ${pr.state==='OPEN'?'':`<section class="drawer-section"><h3>Reviews</h3>${reviews.length?`<ul class="check-list">${reviews.map(r=>`<li>${gemDot(r.state==='APPROVED'?'green':'amber')}<span><strong>${esc(r.login)}${r.bot?' <em>bot</em>':''}</strong><small>${r.state==='APPROVED'?'Approved':'Changes requested'}${r.at?' · '+relative(r.at):''}${r.earlier?' · on an earlier commit':''}</small></span>${r.url?`<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open review">${icon('external')}</a>`:''}</li>`).join('')}</ul>`:'<p class="hint">No approvals or change requests yet.</p>'}
   ${pr.reviewRequests?.length?`<p class="hint">Review requested from ${esc(pr.reviewRequests.map(r=>r.login||r.name||r.slug||'reviewer').join(', '))}.</p>`:''}
   ${e?.rabbit||prSignals(pr).codeRabbit.label!=='Not reported'?`<p class="hint">CodeRabbit: ${esc(prSignals(pr).codeRabbit.label)}${prSignals(pr).codeRabbit.reviewLabel&&prSignals(pr).codeRabbit.reviewLabel!=='No review reported'?' · '+esc(prSignals(pr).codeRabbit.reviewLabel):''}. A passing check does not mean every finding is resolved.</p>`:''}
  </section>`}
  ${pr.state==='OPEN'?`<section class="drawer-section"><h3>Quick local check</h3><p class="hint">Runs on your machine in an isolated worktree. Nothing is posted, pushed or merged.</p><div class="row-actions"><button class="button ghost small" data-do="localRun" data-id="${esc(pr.id)}" data-kind="review" ${isBusy([pr.repo],[pr.id])?'disabled':''}>${icon('eye')}Review</button><button class="button ghost small" data-do="localRun" data-id="${esc(pr.id)}" data-kind="deep" ${isBusy([pr.repo],[pr.id])?'disabled':''}>${icon('sparkles')}Deep review</button><button class="button ghost small" data-do="localRun" data-id="${esc(pr.id)}" data-kind="fix" ${isBusy([pr.repo],[pr.id])?'disabled':''}>${icon('wrench')}Prepare local repair</button></div>
   ${runs.map(r=>`<article class="local-run"><div class="row-between"><strong>${esc(ACTIONS[r.action]?.label||r.action)}</strong>${badge(...runState(r))}${r.head&&r.head!==pr.headRefOid?badge('Older commit','amber'):''}<time>${relative(r.startedAt)}${runAgentLabel(r)?' · '+esc(runAgentLabel(r)):''}</time>${r.status==='running'?`<button class="link-button" data-do="stopRun" data-id="${esc(r.id)}">Stop</button>`:''}</div>${r.error?`<p class="error-text">${esc(r.error)}</p>`:''}${runResult(r)}${r.patch?`<pre class="log">${esc(r.patch)}</pre>`:''}${r.workspace?`<p class="hint">Worktree <code>${esc(r.workspace)}</code></p>`:''}${agentLog(r,runLogEntries(r),'local-'+r.id)}</article>`).join('')}
  </section>`:''}`;
 };
 openModal(draw(),{kind:'drawer',label:'dialog-title',render:draw});
 const pr=state.prs.find(p=>p.id===id);
 if(pr?.state==='OPEN'&&readinessCache.get(id)?.head!==pr.headRefOid)loadReadiness(id);
}
function loadReadiness(id){
 readinessCache.delete(id);refreshModal();
 return api(`/api/prs/${id}/readiness`).then(({pr:fresh,readiness})=>{const i=state.prs.findIndex(p=>p.id===id);if(i>=0)state.prs[i]=fresh;evidenceCache.set(id,fresh.evidence||{});readinessCache.set(id,readiness);render();refreshModal();})
  .catch(e=>{readinessCache.set(id,{failed:e.message});render();refreshModal();});
}
const READY_STATE={passed:['Passed','green'],failed:['Failed','red'],running:['Running','purple'],pending:['Pending','muted'],skipped:['Skipped','muted'],stale:['Stale','amber'],missing:['Missing','red'],blocked:['Blocked','red'],'needs-assessment':['Needs assessment','amber'],'n/a':['Not applicable','muted'],'not-run':['Not run','muted'],'no-evidence':['No Warp Speed evidence','muted'],attention:['Needs a look','amber']};
/* Rows only the journey had: local checks and hooks from Warp Speed's own runs, and reviewer follow-up. They are advisory,
   because they come from this machine or from conversation, not from a gate GitHub enforces. */
const LANE_READY={pass:'passed',fail:'failed',run:'running',warn:'attention',skip:'not-run'};
function journeyRows(pr){
 if(!state.prs.some(p=>p.id===pr.id))return [];
 const run=runsForPR(pr).find(r=>r.kind==='command'&&!r.issueTask),lanes=localLanes(run,pr);
 const roll=list=>{const s=list.map(l=>LANE_READY[l.state]);for(const k of ['failed','running','attention','passed'])if(s.includes(k))return k;return list.length&&list.every(l=>l.word==='no record')?'no-evidence':'not-run';};
 const firstLine=t=>String(t||'').split('\n')[0];
 const row=(id,name,kind,list,reason)=>({id,name,kind,applicability:'advisory',draft:'advisory',after:'advisory',state:roll(list),reason,members:list.length>1?list.map(l=>({name:l.name,state:l.word==='no record'?'no-evidence':LANE_READY[l.state],note:l.word,history:[]})):null});
 const checks=lanes.filter(l=>!HOOK_LANES.has(l.id)),ran=checks.filter(l=>l.state!=='skip');
 const out=[row('local-checks','Local checks','local',checks,ran.length?`${ran.filter(l=>l.state==='pass').length} of ${ran.length} groups passed${checks.length>ran.length?`, ${checks.length-ran.length} not run`:''}. ${firstLine(ran[0]?.reason)}`:firstLine(checks[0]?.reason))];
 for(const id of ['l-commit','l-push']){const l=lanes.find(x=>x.id===id);if(l)out.push(row(id==='l-commit'?'commit-hooks':'push-hooks',l.name,'local',[l],l.state==='skip'?firstLine(l.reason):`${l.word}. ${String(l.reason||'').split('\n').slice(1,3).join(' ')}`.trim()));}
 const follow=queueLanes(pr).filter(l=>l.id!=='q-merge');
 if(follow.length)out.push({...row('follow-up','Reviewer follow-up','follow-up',follow,follow.map(l=>l.reason).join(' ')),members:follow.map(l=>({name:l.name,state:LANE_READY[l.state],note:l.word,history:[]}))});
 return out;
}
// The matrix lists rows under the journey station that shows them, in journey order, so both read the same way.
const MATRIX_STATIONS=()=>[JS.local,JS.commit,JS.push,JS.ci,JS.images,JS.review,JS.ready,JS.rabbit,JS.e2e,JS.queue];
// A station reads as its worst check, so one failure colors the step it happens at.
const READY_ROLL=[['red',['failed','missing','blocked']],['purple',['running']],['amber',['stale','needs-assessment','attention']],['muted',['pending','not-run','no-evidence']]];
const stationTone=list=>READY_ROLL.find(([,s])=>list.some(r=>s.includes(r.state)))?.[0]||(list.every(r=>r.state==='skipped')?'skipped':'green');
const STATION_WORD={red:'Failed',purple:'Running',amber:'Needs a look',muted:'Not yet',skipped:'Skipped',green:'Passed'};
const READY_TONE={blocked:'ruby',eligible:'emerald',handoff:'emerald','draft-running':'amethyst','review-running':'amethyst',closed:'muted'};
function readinessRow(r){
 const [label,tone]=READY_STATE[r.state]||[r.state,'muted'];
 const link=r.url?` <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open evidence for ${esc(r.name)}">${icon('external')}</a>`:'';
 const at=r.at?`<small>${relative(r.at)}</small>`:'';
 const member=m=>{const [l,t]=READY_STATE[m.state]||[m.state,'muted'];return `<li>${gemDot(t)}<span>${m.url?`<a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(m.name)}</a>`:esc(m.name)}<small>${esc(l)}${m.note?` · ${esc(m.note)}`:''}${m.required===false?' · advisory':''}${m.at?` · ${relative(m.at)}`:''}${m.history?.length?` · ${plural(m.history.length,'earlier attempt')}`:''}</small></span>${m.history?.length?`<details><summary>History</summary><ul>${m.history.map(h=>`<li>${esc((READY_STATE[h.state]||[h.state])[0])}${h.at?` · ${relative(h.at)}`:''}${h.url?` <a href="${esc(h.url)}" target="_blank" rel="noopener noreferrer">run</a>`:''}</li>`).join('')}</ul></details>`:''}</li>`;};
 const evidence=r.members?.length?`<details class="ready-members" data-key="ready-${esc(r.id)}" ${isOpen('ready-'+r.id)?'open':''}><summary>${esc(r.reason)}</summary><ul class="check-list">${r.members.map(member).join('')}</ul></details>`:`<span>${esc(r.reason)}</span>`;
 return `<li class="rflow-check ready-${esc(r.state)}"><div class="rflow-check-head">${gemDot(tone)}<strong title="${esc(r.applicabilityReason||'')}">${esc(r.name)}</strong><span class="rflow-word tone-${TONES[tone]||tone}">${esc(label)}</span>${link}</div><div class="ready-evidence">${evidence}${at}</div></li>`;
}
function readinessFlow(grouped){
 return `<ol class="rflow">${grouped.map(([st,list],i)=>{const tone=stationTone(list);
  return `<li class="rflow-step tone-${tone==='skipped'?'muted':TONES[tone]||tone}"><span class="rflow-node" aria-hidden="true">${tone==='green'?icon('check'):tone==='skipped'?icon('minus'):i+1}</span><div class="rflow-body"><header class="rflow-head">${icon(JOURNEY_STATIONS[st][0])}<strong>${esc(JOURNEY_STATIONS[st][1])}</strong>${JOURNEY_STATIONS[st][2]?`<small>${esc(JOURNEY_STATIONS[st][2])}</small>`:''}<span class="rflow-word">${esc(STATION_WORD[tone])}</span></header>${['green','skipped'].includes(tone)?`<details class="rflow-fold" data-key="rflow-${st}" ${isOpen('rflow-'+st)?'open':''}><summary>${list.length===1?esc(list[0].name):plural(list.length,'check')} ${list.every(r=>r.state==='skipped')?'skipped':'passed'}</summary><ul class="rflow-checks">${list.map(readinessRow).join('')}</ul></details>`:`<ul class="rflow-checks">${list.map(readinessRow).join('')}</ul>`}</div></li>`;}).join('')}</ol>`;
}
/* The matrix is the current round's. A Goal round that has not pushed yet has no head to judge: what ran on the old
   head is history, and every station after Repair runs again on the push. */
function repairInProgress(pr){
 const run=runsForPR(pr).find(r=>r.status==='running'&&r.kind==='command'&&!r.issueTask&&r.goal);
 if(!run||run.goal.state!=='working')return null;
 const r=run.goal.rounds?.at(-1);if(r?.head&&r.head!==pr.headRefOid)return null;
 return {run,no:roundCount(prStarts(pr))||1};
}
// The Repair, or the launch that opened it, working on a PR right now.
const prRunning=pr=>runsForPR(pr).find(r=>['running','queued'].includes(r.status)&&!sideRun(r));
function readinessPanel(pr,x){
 const head=`<header class="row-between"><h3>Readiness</h3><a class="link-button" href="${esc(pr.url)}/checks" target="_blank" rel="noopener noreferrer">All checks on GitHub ${icon('external')}</a></header>`;
 if(!x)return `<section class="drawer-section readiness">${head}<p class="hint">${icon('refresh','spin')}Reading checks, reviews and branch rules for ${esc(pr.headRefOid?.slice(0,7)||'this commit')}…</p></section>`;
 if(x.failed)return `<section class="drawer-section readiness">${head}<p class="error-text">${esc(x.failed)}</p><button class="button ghost small" data-do="reloadReadiness" data-id="${esc(pr.id)}">${icon('refresh')}Retry</button></section>`;
 const s=x.summary,gates=x.rows.filter(r=>r.applicability!=='n/a'),na=x.rows.filter(r=>r.applicability==='n/a'),all=[...gates,...journeyRows(pr)];
 const working=repairInProgress(pr);
 const current=working?[{id:'round',name:`Round ${working.no}`,kind:'local',state:'running',reason:'Repairing now. The stations below run again on its push.'},
  ...all.map(r=>STATION_OF(r)===JS.local?r:{...r,state:'not-run',reason:'Runs after the repair is pushed.',members:null,url:'',at:''})]:all;
 const grouped=MATRIX_STATIONS().map(st=>[st,current.filter(r=>(r.id==='round'?JS.local:STATION_OF(r))===st)]).filter(([,list])=>list.length);
 if(working)return `<section class="drawer-section readiness">${head}
  <div class="ready-summary tone-amethyst"><div><strong>Repair in progress</strong><p>Round ${working.no} is working on this PR. Every check below runs on the head it pushes.</p></div>${(r=>r?`<button type="button" class="button ghost small" data-do="stopRun" data-id="${esc(r.id)}">${icon('stop')}Stop Repair</button>`:'')(prRunning(pr))}</div>
  ${readinessFlow(grouped)}
 </section>`;
 const busy=isBusy([pr.repo],[pr.id]);
 const human=x.rows.find(r=>r.id==='human');
 const action=pr.isDraft?`<button class="button ${x.canMarkReady?'primary':'ghost'} small" data-do="markReady" data-id="${esc(pr.id)}" ${x.canMarkReady&&!busy?'':'disabled'} title="${esc(x.canMarkReady?'Mark this PR ready for review on GitHub':s.detail)}">${icon('check')}Mark ready for review</button>`
  :human&&human.state!=='passed'?(s.asked?.length?`<button class="button ghost small" data-do="requestReview" data-id="${esc(pr.id)}" ${busy?'disabled':''} title="Request more reviewers">${icon('eye')}Add reviewers</button>`:`<button class="button ${s.state==='handoff'?'primary':'ghost'} small" data-do="requestReview" data-id="${esc(pr.id)}" ${busy?'disabled':''} title="Request reviewers and post a handoff comment">${icon('eye')}Request review</button>`):'';
 return `<section class="drawer-section readiness">${head}
  <div class="ready-summary tone-${s.rereview?'topaz':s.tone||READY_TONE[s.state]||'muted'}"><div><strong>${esc(s.label)}</strong><p>${esc(s.detail)}</p>${s.facets?.length?`<p class="ready-facets">${s.facets.map(f=>`<span class="ready-facet">${gemDot(f.tone)}${esc(f.label)}</span>`).join('')}</p>`:''}${pr.parent?`<p>Stacked on <a href="${esc(pr.parent.url)}" target="_blank" rel="noopener noreferrer">#${esc(pr.parent.number)}</a>${pr.parent.author?` by @${esc(pr.parent.author)}`:''}, still open. Base-branch conflicts and failures here usually move with that PR.</p>`:''}<small>Head <code>${esc(x.head.slice(0,7))}</code> · base ${esc(x.base.ref)}${x.base.sha?` at <code>${esc(x.base.sha.slice(0,7))}</code>`:''}${x.fetchedAt?` · read ${relative(x.fetchedAt)}`:''} <button class="link-button" data-do="reloadReadiness" data-id="${esc(pr.id)}">${icon('refresh')}Recheck</button></small></div>${action}</div>
  ${readinessFlow(grouped)}
  ${na.length?`<p class="hint">Not applicable here: ${na.map(r=>`${esc(r.name)} (${esc(r.reason.replace(/\.$/,''))})`).join(' · ')}.</p>`:''}
 </section>`;
}
/* The handoff comment posted with the review request, the way a review is requested at Google: what is ready, what
   the change does in a sentence from the PR's own description, and one line of status. The PR page already shows every
   check, so the comment does not repeat them; only gates that have not passed are listed. */
function prOutcome(body){
 const m=String(body||'').match(/^#{1,3}\s*(?:outcome|summary|what(?:'s| is) changed?|description)\s*\n+([\s\S]*?)(?=\n#{1,3}\s|$)/im);
 const text=publicOnly(String(m?.[1]||'').replace(/^\s*[-*]\s+/gm,'').replace(/\s+/g,' ').trim());
 return text.match(/^.{20,320}?[.!?](?=\s|$)/)?.[0]||'';
}
function handoffComment(pr,x,{focus=''}={}){
 // Merge-time rows such as branch protection wait on the review this comment asks for, so they are not listed as unpassed.
 const rows=x.rows.filter(r=>r.applicability!=='n/a'&&r.id!=='human'),open=rows.filter(r=>r.after!=='merge'&&!['passed','skipped','advisory','n/a'].includes(r.state));
 const issues=linkedIssues(pr).map(i=>`#${i.number}`);
 const lines=[`Ready for review at \`${x.head.slice(0,7)}\`${issues.length?`, fixing ${issues.join(', ')}`:''}.`];
 const what=prOutcome(pr.body);if(what)lines.push('',what);
 const status=handoffStatus(rows);if(status)lines.push('',status);
 if(focus)lines.push('',`Worth a close look: ${focus.replace(/^worth a close look:\s*/i,'').replace(/\.?$/,'.')}`);
 lines.push('','Waiting on a review.');
 if(open.length)lines.push('','Not passed yet:',...open.map(r=>`- ${r.name}: ${String(r.reason||READY_STATE[r.state]?.[0]||r.state).trim().replace(/\.?$/,'.')}`));
 return lines.join('\n');
}
// A PR is stalled when Warp Speed's work on it stopped changing anything: repeated runs without a push, or many runs
// overall, or nothing at all has happened on GitHub for two weeks. Project-wide runs count through their per-PR
// results. Returns the reason, or null.
const PUSHING=['repair','goal','autopilot','chain'],QUIET_DAYS=14;
function prStall(pr){
 if(pr.state!=='OPEN'||isBusy([pr.repo],[pr.id]))return null;
 // Ready for human review on its latest commit, it waits on reviewers, and runs that push nothing are expected.
 if(pr.readiness?.state==='handoff'&&pr.readiness.head===pr.headRefOid)return null;
 // Shepherd's own reading wins: a PR it judged waiting on others, or is moving, is not stalled.
 if(['waiting','working','held'].includes(state.monitor?.prs?.[pr.id]?.state))return null;
 const still=noProgressRuns(pr);
 if(still>=3)return `No progress across the last ${still} Reload and Repair runs: same commit, nothing pushed.`;
 const runs=state.runs.filter(r=>((r.prIds||[]).includes(pr.id)||r.prResults?.some(x=>x.prId===pr.id))&&PUSHING.includes(r.action)&&r.status!=='running'&&!r.intent);
 const idle=[];for(const r of runs){if(r.prResults?.some(x=>x.prId===pr.id&&x.pushed>0))break;idle.push(r);}
 if(idle.length>=2)return `The last ${idle.length} Warp Speed runs on it pushed nothing.`;
 if(runs.length>=4)return `${runs.length} Warp Speed runs so far and it is still not merge-ready.`;
 const quiet=Math.floor((Date.now()-Date.parse(pr.updatedAt||''))/864e5);
 if(quiet>=QUIET_DAYS)return `Nothing has happened on GitHub for ${quiet} days: no commits, reviews or comments.`;
 return null;
}
// Mirrors lib/pr-progress.js: Reload, Repair and Goal runs that found the PR on the same head with nothing pushed.
function noProgressRuns(pr){
 let n=0,head=null;
 for(const r of state.runs){
  if(!['status',...PUSHING].includes(r.action)||r.status==='running'||r.intent||r.reviewTask||r.issueTask)continue;
  const x=r.prResults?.find(p=>p.prId===pr.id);
  if(!x&&!(r.prIds||[]).includes(pr.id))continue;
  if(x?.pushed>0||(x?.headBefore&&x?.headAfter&&x.headBefore!==x.headAfter))break;
  const h=x?.headAfter||x?.head||null;
  if(h&&head&&h!==head)break;
  head||=h;n++;
 }
 return n;
}
function latestDecision(pr){return state.runs.find(r=>r.intent==='decide'&&(r.prIds||[]).includes(pr.id));}
const DECISION_LABEL={'handoff-review':'Hand off for review','run-evidence':'Produce the missing evidence','repair':'Repair once more','wait-dependency':'Wait for a dependency','escalate-decision':'Escalate a maintainer decision','close':'Close as obsolete'};
const CONSTRAINT_LABEL={'code-defect':'Code defect','missing-evidence':'Missing evidence','tooling-gap':'Tooling or process gap','dependency':'Dependency','maintainer-decision':'Maintainer decision','review-bandwidth':'Waiting for a reviewer','obsolete':'Obsolete'};
function staleNote(pr){
 const x=pr.readiness,now=x&&!x.failed&&x.head===pr.headRefOid?x.summary:null;
 return `The PR has a new commit since this decision, so its next steps may no longer apply.${now?` Readiness on ${pr.headRefOid.slice(0,7)} now reads: ${now.label}.`:''}`;
}
function decisionPanel(pr,p){
 const run=latestDecision(pr),stall=prStall(pr),busy=isBusy([pr.repo],[pr.id]);
 const decideBtn=(label,tone='primary')=>`<button class="button ${tone} small" data-do="decidePR" data-id="${esc(pr.id)}" ${busy||!p?'disabled':''} title="Read-only. Reads the PR's whole history and proposes one next move; nothing is posted until you confirm.">${icon('compass')}${label}</button>`;
 if(run?.status==='running')return `<section class="drawer-section decision"><h3>Decision</h3><p class="hint">${icon('refresh','spin')}Reading the PR's history, checks, reviews and dependencies…</p></section>`;
 const d=run?.status==='completed'?run.decision:null;
 if(!d)return stall||run?`<section class="drawer-section decision"><div class="callout topaz">${icon('alert')}<div><strong>${stall?'Stalled':'No decision returned'}</strong><p>${esc(stall||run?.error||'The last Decide run returned no decision.')} Warp Speed can read its whole history and decide the next move for you.</p>${decideBtn('Decide for me')}</div></div></section>`:'';
 const stale=run.decisionHead&&run.decisionHead!==pr.headRefOid;
 const list=(title,xs)=>xs?.length?`<h4>${title}</h4><ul class="decision-list">${xs.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'';
 const actions=d.actions?.length?`<h4>Next steps</h4><ol class="decision-list">${d.actions.map(a=>`<li><b>${esc(a.kind.replace(/-/g,' '))}</b> ${/\n|^gh |--|-f /.test(a.detail)?`<pre class="log">${esc(a.detail)}</pre>`:esc(a.detail)}</li>`).join('')}</ol>`:'';
 const who=d.reviewers?.length?`<h4>Suggested reviewers</h4><ul class="decision-list">${d.reviewers.map(r=>`<li><b>@${esc(r.login)}</b> ${esc(r.why)}</li>`).join('')}</ul>`:'';
 const asked=requestedReviewers(pr);
 const go=(d.decision==='handoff-review'||d.actions?.some(a=>a.kind==='request-review'))&&asked.length?`<span class="hint">${icon('eye')}Review requested from ${esc(nameList(asked))}.</span>`
  :d.decision==='handoff-review'||d.actions?.some(a=>a.kind==='request-review')?`<button class="button primary small" data-do="decisionHandoff" data-id="${esc(pr.id)}" ${busy?'disabled':''}>${icon('eye')}Request review with these findings</button>`
  :d.decision==='repair'?`<button class="button primary small" data-do="workOnPR" data-id="${esc(pr.id)}">${icon('wrench')}Repair in workspace</button>`
  :d.decision==='close'&&d.comment?`<button class="button primary small" data-do="copy" data-text="${esc(d.comment)}" title="Warp Speed never posts it. Copy it, edit it if you like, and post it on the PR yourself.">${icon('copy')}Copy closing comment</button>`:'';
 return `<section class="drawer-section decision"><header class="row-between"><h3>Decision</h3><small>${esc(relative(run.finishedAt||run.startedAt))}${run.decisionHead?` · on <code>${esc(run.decisionHead.slice(0,7))}</code>`:''}</small></header>
  <div class="decision-card tone-${stale?'muted':d.decision==='repair'?'topaz':d.decision==='close'?'muted':'sapphire'}${stale?' decision-stale':''}"><small>${esc(CONSTRAINT_LABEL[d.constraint]||'Decision')}${stale?' · superseded':''}</small><strong>${esc(DECISION_LABEL[d.decision])}</strong><p>${esc(d.summary)}</p>
  ${stale?`<p class="hint">${icon('alert')}${esc(staleNote(pr))}</p>`:''}
  ${d.decision==='close'&&d.comment&&!stale?`<h4>Proposed closing comment</h4><pre class="log">${esc(d.comment)}</pre>`:''}
  <div class="row-actions">${stale?'':go}${decideBtn(stale?'Decide again':'Re-decide',stale?'primary':'ghost')}</div></div>
  <details class="report" data-key="dec-${esc(run.id)}" ${isOpen('dec-'+run.id)?'open':''}><summary>Findings</summary>${list('Evidence',d.evidence)}${list('Not blockers',d.notBlockers)}${actions}${who}${d.focus?`<h4>Review focus</h4><p>${esc(d.focus)}</p>`:d.comment&&d.decision!=='close'?`<h4>Handoff comment</h4><pre class="log">${esc(d.comment)}</pre>`:''}</details>
 </section>`;
}
// The reviewers the project's "Launch next issue" rule lists, for any line of the same repository.
// Without a rule, the reviewers saved for the repository. Asked only when nothing is recommended for the PR.
const repoReviewers=repo=>(state.schedules||[]).find(s=>s.kind==='review'&&state.projects.find(p=>p.id===s.projectId)?.repo?.toLowerCase()===String(repo).toLowerCase())?.reviewers||state.settings?.reviewers?.[String(repo).toLowerCase()]||[];
const projectReviewers=pr=>repoReviewers(pr.repo);
// Repositories where GitHub refused this user's reviewer request, for this session.
const noReviewRights=new Set();
function requestReviewDialog(id,prefill=null){
 const pr=state.prs.find(p=>p.id===id),x=readinessCache.get(id);if(!pr||!x?.rows)return;
 const denied=noReviewRights.has(pr.repo.toLowerCase());
 const human=x.rows.find(r=>r.id==='human'),asked=new Set((pr.reviewRequests||[]).map(r=>r.login).filter(Boolean));
 // Recommended first (GitHub's suggestions, then recent approvers); the saved list only when nothing is recommended.
 const rec=human?.recommended||[],ruled=rec.length?[]:projectReviewers(pr).filter(l=>l.toLowerCase()!==String(pr.author?.login||'').toLowerCase());
 const pool=rec.length?rec:ruled,picked=pool.filter(l=>!asked.has(l)).slice(0,Math.max(0,2-asked.size));
 const suggested=[...new Set([...pool,...(prefill?.reviewers||[]).map(r=>r.login).filter(Boolean)])];
 const notReady=reviewGate({...pr,readiness:{...x.summary,head:x.head}});
 openModal(`<form id="request-review-form" class="dialog-form">
  <header class="dialog-head"><span class="dialog-icon">${icon('eye')}</span><div><h2 id="dialog-title">Request review on #${esc(pr.number)}</h2><p>Warp Speed requests the reviewers you choose on GitHub, then posts your handoff comment as you. Nothing is approved or merged.</p></div></header>
  <section class="dialog-section"><h3>Reviewers</h3>
   ${suggested.length?`<div class="rr-reviewers">${suggested.map((l,i)=>`<label class="rr-reviewer"><input type="checkbox" name="reviewer" value="${esc(l)}" ${picked.includes(l)?'checked':''} ${asked.has(l)?'disabled':''}><span>${esc(l)}</span>${asked.has(l)?'<small>already requested</small>':''}</label>`).join('')}</div><p class="hint">${rec.length?'Recommended for this PR: GitHub\'s suggestions first, then the most active approvers on PRs merged in the last 7 days.':'Nothing is recommended for this PR, so these are the reviewers saved for the project.'}</p>`:'<p class="hint">No recent approvers found. Add logins below.</p>'}
   <label class="field-label" for="rr-extra">Other reviewers</label><input class="field" id="rr-extra" name="extra" placeholder="GitHub logins, separated by spaces">
  </section>
  <section class="dialog-section"><h3>Handoff comment</h3>
   <label class="rr-reviewer rr-post"><input type="checkbox" name="post" checked><span>Post this comment with the request</span></label>
   ${(comment=>`<textarea class="field rr-comment" name="comment" rows="14" aria-label="Handoff comment">${esc(comment)}</textarea>
   ${prefill?.focus&&!prefill.aiCommentsAllowed?'<p class="hint">This project does not allow AI-written comments, so the decision\'s focus note is left out. Add it yourself from the Findings if you want it.</p>':''}`)(handoffComment(pr,x,{focus:prefill?.aiCommentsAllowed?prefill.focus:''}))}
  </section>
  ${notReady?`<p class="hint">Reviewers are requested once the PR is ready for review. ${esc(notReady)}</p>`:''}
  <p class="error-text" role="alert" data-form-error>${denied?'You cannot request reviewers on this repository. Post the comment instead.':''}</p>
  <footer class="dialog-actions"><button type="button" class="button ghost" data-do="prDetail" data-id="${esc(id)}">Cancel</button><button type="button" class="button ${denied?'primary':'ghost'}" data-do="confirmRequestReview" data-comment-only="1" data-id="${esc(id)}" ${denied?'':'hidden'}>${icon('message')}Post comment only</button><button type="button" class="button primary" data-do="confirmRequestReview" data-id="${esc(id)}" ${denied||notReady?'disabled':''} ${notReady?`title="${esc(notReady)}"`:''}>${icon('eye')}Request review</button></footer>
 </form>`,{label:'dialog-title'});
}
function markReadyDialog(id){
 const pr=state.prs.find(p=>p.id===id),x=readinessCache.get(id);if(!pr||!x?.canMarkReady)return;
 openModal(`<div class="dialog-head"><span class="dialog-icon">${icon('check')}</span><div><h2 id="dialog-title">Mark #${esc(pr.number)} ready for review?</h2><p>Warp Speed rechecks every draft-exit gate on GitHub first, then changes only the draft state. It does not request reviewers.</p></div></div>
  <section class="dialog-section"><h3>Passed on <code>${esc(x.head.slice(0,7))}</code></h3><ul class="ready-list">${x.passed.map(n=>`<li>${gemDot('green')}${esc(n)}</li>`).join('')}</ul></section>
  ${x.deferred.length?`<section class="dialog-section"><h3>Runs after promotion</h3><ul class="ready-list">${x.deferred.map(n=>`<li>${gemDot('muted')}${esc(n)}</li>`).join('')}</ul><p class="hint">Warp Speed tracks these on the PR until they finish. The PR is not handed to reviewers until they pass.</p></section>`:''}
  <p class="error-text" role="alert" data-form-error></p>
  <footer class="dialog-actions"><button type="button" class="button ghost" data-do="prDetail" data-id="${esc(id)}">Cancel</button><button type="button" class="button primary" data-do="confirmMarkReady" data-id="${esc(id)}">${icon('check')}Mark ready for review</button></footer>`,{label:'dialog-title'});
}

/* ───────────────────────── Activity ───────────────────────── */

function activityPage(){
 if(!loaded)return loadingBlock('Loading activity…');
 const p=project(),batches=state.batches||[];
 const inBatch=new Set(batches.flatMap(b=>b.projects.map(x=>x.runId).filter(Boolean)));
 const inP=(entry,q)=>!q||(entry.batch?entry.batch.projects.some(x=>x.projectId===q.id):runInProject(entry.run,q));
 const every=[...batches.map(b=>({id:b.id,at:b.startedAt,batch:b,status:b.status})),...state.runs.filter(r=>!inBatch.has(r.id)).map(r=>({id:r.id,at:r.startedAt,run:r,status:runBlock(r)?'blocked':r.status}))].sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 // What is running now leads, however long ago it started; the rest follows newest first.
 const entries=every.filter(e=>inP(e,p)),live=entries.filter(e=>e.status==='running');
 const shown=[...live,...entries.filter(e=>e.status!=='running').slice(0,ui.activityLimit)];
 let lastDay='';
 const timeline=shown.map(e=>{const day=e.status==='running'?'Running now':dayLabel(e.at);const head=day!==lastDay?`<h4 class="day">${esc(day)}</h4>`:'';lastDay=day;return head+(e.batch?batchEntry(e.batch):runEntry(e.run));}).join('');
 /* Projects down the left, as Herdr lists its spaces: each with its running and needs-a-look counts, projects with work
    running first, so where things are happening is visible whichever project is open. */
 const tally=q=>{const xs=every.filter(e=>inP(e,q));return {all:xs.length,running:xs.filter(e=>e.status==='running').length,attention:xs.filter(e=>['failed','interrupted','blocked'].includes(e.status)).length};};
 const spaces=[...state.projects].map(q=>({q,t:tally(q)})).sort((a,b)=>(b.t.running>0)-(a.t.running>0)||(b.t.all>0)-(a.t.all>0)||a.q.name.localeCompare(b.q.name));
 const space=(id,logo,name,t,on)=>`<button type="button" class="space-row${on?' is-on':''}${t.all?'':' is-quiet'}" data-do="pickProject" data-value="${esc(on?'all':id)}" aria-current="${on?'true':'false'}"${on?' title="Show every project"':''}>${logo}<span class="space-name">${esc(name)}</span>${t.running?`<span class="space-run" title="${plural(t.running,'run')} running">${gemDot('amethyst','pulse')}${t.running}</span>`:''}${t.attention?`<span class="space-flag" title="${plural(t.attention,'run')} need a look">${t.attention}</span>`:''}</button>`;
 const working=activeRuns().filter(r=>r.status==='running'),nudge=state.monitor;
 const watched=Object.values(nudge?.prs||{}).filter(e=>!e.done&&!e.paused).length;
 const nudgeRow=nudge?`<button type="button" class="agent-row" data-do="nav" data-page="nudge" title="Open Shepherd and its points"><span class="logo logo-sm space-all">${icon('shield')}</span><span class="agent-text"><span class="space-name">Shepherd</span><small>${nudge.on===false?badge('off','muted'):nudge.checking?badge('checking','purple'):badge('watching','green')} ${plural(watched,'PR')}</small></span></button>`:'';
 const agentName=r=>{const nums=[...new Set([r.prId,...(r.prIds||[])].map(id=>state.prs.find(x=>x.id===id)?.number).filter(Boolean))];
  return nums.length?`${runProjects(r)[0]?.name||projectNameByRepo(runRepos(r)[0]||'')} ${nums.map(n=>'#'+n).join(', ')}`:runScopeName(r);};
 const focus=ui.activityAgent&&state.runs.find(r=>r.id===ui.activityAgent);
 const agent=r=>{const q=runProjects(r)[0];
  return `<button type="button" class="agent-row${focus?.id===r.id?' is-on':''}" data-do="focusRun" data-id="${esc(r.id)}" aria-current="${focus?.id===r.id?'true':'false'}" title="${esc(runTitle(r))}">${q?projectLogo(q,'sm'):`<span class="logo logo-sm space-all">${icon('sparkles')}</span>`}<span class="agent-text"><span class="space-name">${esc(agentName(r))}</span><small><span class="agent-label">${gemDot('amethyst','pulse')}working</span>${esc(ACTIONS[runAction(r)]?.label||'Agent')} · ${esc(elapsed(r.startedAt))}</small></span></button>`;};
 const rail=`<aside class="activity-spaces panel"><nav aria-label="Projects"><h3>Projects</h3>${spaces.map(({q,t})=>space(q.id,projectLogo(q,'sm'),q.name,t,!focus&&p?.id===q.id)).join('')}</nav>
  <section class="activity-agents" aria-label="Agents working"><h3>Agents working${working.length?` <span class="count">${working.length}</span>`:''}</h3>${nudgeRow}${working.length?working.map(agent).join(''):nudgeRow?'':'<p class="hint">No agent is working now.</p>'}</section></aside>`;
 if(focus){const [label,tone]=runState(focus);
  return `${pageHeader('Activity',`What ${esc(agentName(focus))} is doing.`)}
 <div class="activity-layout">
  ${rail}
  <section class="agent-focus tone-${tone}" data-scroll="${esc(focus.id)}"><header class="agent-focus-head"><span class="timeline-icon tone-${tone}">${icon(ACTIONS[runAction(focus)]?.icon||'sparkles')}</span><strong>${esc(runTitle(focus).replace(/ · .*$/,''))} · ${esc(agentName(focus))}</strong>${badge(label,tone)}${focus.status==='running'?`<button class="button ghost small" data-do="stopRun" data-id="${esc(focus.id)}">${icon('stop')}Stop</button>`:''}</header>${journeyStrip(focus,{logs:false})}${agentTerminal(focus)}</section>
 </div>`;}
 return `${pageHeader('Activity',`Every run, what it did and what it found${p?` in ${esc(p.name)}`:''}.`)}
 <div class="activity-layout">
  ${rail}
  <section class="timeline">${timeline||emptyState('activity','No runs yet','Runs you start from a Workspace appear here with their reports.','<button class="button ghost" data-do="nav" data-page="workspace">'+icon('workspace')+'Go to Workspace</button>')}${entries.length>shown.length?`<button class="load-more" data-do="moreActivity">Show older · ${shown.length} of ${entries.length}</button>`:''}</section>
 </div>`;
}
/* Shepherd as an agent: each nudge that started a PR agent, newest first, with the PR it moved and how that ended.
   Reaching ready for review is its success metric, counted overall and per project. */
const nudgeRfr=n=>Boolean(n.landed||n.outcome?.rfr||/^(Reached ready for review|Landed)/.test(n.outcome?.text||''));
// Same scoring as lib/monitor.js nudgeReward: 1 for moving a stalled PR, 3 more for ready for review, 5 more for landing,
// less 1 for the agent run each nudge starts.
const nudgePoints=n=>!n.outcome&&!n.landed?null:-1+(n.outcome?.win||n.landed?1:0)+(nudgeRfr(n)?3:0)+(n.landed?5:0);
const NUDGE_PERIODS=[['day','Today',864e5],['week','7 days',7*864e5],['all','All time',Infinity]];
/* Shepherd's one reward: points. Each agent Shepherd starts costs 1; moving the PR earns 1, ready for review 3 more and
   landing 5 more. The board on the Shepherd page charts them for a period: over time, through the funnel and by project. */
function nudgeBoard(m,p){
 const span=(NUDGE_PERIODS.find(x=>x[0]===ui.nudgePeriod)||NUDGE_PERIODS[1])[2],from=Date.now()-span;
 const all=Object.entries(m.prs||{}).flatMap(([prId,e])=>(e.nudges||[]).filter(n=>n.runId&&(Date.parse(n.at)||0)>=from).map(n=>({n,e,prId,pr:state.prs.find(x=>x.id===prId),run:state.runs.find(r=>r.id===n.runId)})))
  .filter(x=>!p||(x.pr?projectOf(x.pr)?.id===p.id:x.e.repo===p.repo)).sort((a,b)=>String(b.n.at).localeCompare(String(a.n.at)));
 const graded=all.filter(x=>x.n.outcome||x.n.landed),rfr=all.filter(x=>nudgeRfr(x.n)),moved=all.filter(x=>x.n.outcome?.win||x.n.landed),landed=all.filter(x=>x.n.landed);
 const points=all.reduce((a,x)=>a+(nudgePoints(x.n)||0),0),rate=graded.length?Math.round(100*rfr.length/graded.length):null;
 const pts=v=>`${v>0?'+':v<0?'−':''}${Math.abs(v)}`;
 const tone=v=>v>0?' is-up':v<0?' is-down':'';
 // Points over the period: each hour today, each day of the week, each week of all time (the last twelve).
 const HOUR=36e5,DAY=864e5,first=Math.min(Date.now(),...all.map(x=>Date.parse(x.n.at)||Date.now()));
 const [size,count]=span===DAY?[HOUR,24]:span===7*DAY?[DAY,7]:[7*DAY,Math.min(12,Math.max(1,Math.ceil((Date.now()-first)/(7*DAY))))];
 const end=span===7*DAY?new Date(new Date().setHours(24,0,0,0)).getTime():Date.now(),slots=Array.from({length:count},(_,i)=>({at:end-(count-i)*size,v:0}));
 for(const x of all){const i=Math.floor(((Date.parse(x.n.at)||0)-(end-count*size))/size);if(slots[i])slots[i].v+=nudgePoints(x.n)||0;}
 const label=(t,i)=>size===HOUR?(i%6?'':new Date(t).toLocaleTimeString([],{hour:'numeric'})):size===DAY?new Date(t).toLocaleDateString([],{weekday:'narrow'}):(i%3?'':new Date(t).toLocaleDateString([],{month:'short',day:'numeric'}));
 // A column chart around a zero line: earned points rise above it, spent points hang below.
 const cols=(items,cls)=>{const top=Math.max(1,...items.map(c=>Math.abs(c.v)));
  return `<div class="nb-cols ${cls}">${items.map(c=>`<div class="nb-col" title="${esc(c.title||'')}"><div class="nb-up">${c.v>0?`${c.tag??''}<i style="height:${(100*c.v/top*.82).toFixed(1)}%"></i>`:''}</div><div class="nb-down">${c.v<0?`<i style="height:${(100*-c.v/top*.82).toFixed(1)}%"></i>${c.tag??''}`:''}</div><span class="nb-axis">${c.axis||''}</span></div>`).join('')}</div>`;};
 const timeline=cols(slots.map((s,i)=>({v:s.v,axis:esc(label(s.at,i)),title:`${pts(s.v)} points`})),'is-time');
 const steps=[[all.length,'Agents'],[moved.length,'Moved'],[rfr.length,'Ready for review'],[landed.length,'Landed']];
 const funnel=`<div class="nb-funnel">${steps.map(([v,l],i)=>`<div class="nb-step"><span>${l}</span><div class="nb-track"><i style="width:${all.length?Math.max(v?2:0,100*v/all.length).toFixed(1):0}%"></i></div><b>${v}</b><small>${i&&steps[i-1][0]?`${Math.round(100*v/steps[i-1][0])}%`:''}</small></div>`).join('')}</div>`;
 return `<section class="nb-board" aria-label="Shepherd points">
  <div class="nb-top"><h4>Points</h4>${segmented('nudgePeriod',NUDGE_PERIODS.map(([k,l])=>[k,l]),ui.nudgePeriod||'week')}</div>
  <div class="nb-grid">
   <div class="nb-card nb-score-card"><div class="nb-total" title="−1 per agent run · +1 moved · +3 ready for review · +5 landed"><strong class="${tone(points)}">${pts(points)}</strong><small>points${rate==null?'':` · ${rate}% reach ready for review`}</small></div>${timeline}</div>
   <div class="nb-card"><h5>Funnel</h5>${funnel}</div>
  </div>
 </section>`;
}
/* Self-improvement on its own page: after each landed PR a read-only run studies how Warp Speed carried it and sorts
   each fix by where it belongs (the shared skills, this project's adapter, or Warp Speed's own engine); a weekly pass
   tries the rest. */
function improvePage(){
 if(!loaded)return loadingBlock('Loading self-improvement…');
 const p=project(),head=pageHeader('Self-improvement','After each landed PR, Warp Speed studies the run and improves its skills, the project adapter and its own engine.',projectSelect('factory-project'));
 if(!p)return head+'<p class="hint pad">Pick a project.</p>';
 const im=factoryData(`/api/factory/improve?project=${encodeURIComponent(p.id)}`);
 return head+(im?.data?fxImprove(im.data,p,name=>`<section class="panel" data-panel="${name}">`):im?.error?`<p class="hint pad">${esc(im.error)}</p>`:loadingBlock('Reading what it learned…'));
}
/* ───────────────────────── Factory ───────────────────────── */
/* The Tokenomics page: how Warp Speed is doing across PRs, read from its own run records: time and repair rounds to ready
   for review, how often someone had to start a PR again, reverts and spend, plus the settings from the factory file. */
const factoryCache=new Map();
function factoryData(path){
 const c=factoryCache.get(path);
 if(!c?.loading&&(!c||Date.now()-c.at>120000)){
  factoryCache.set(path,{...c,loading:true});
  api(path).then(data=>{factoryCache.set(path,{data,at:Date.now()});render();},error=>{factoryCache.set(path,{error:String(error?.message||error),at:Date.now()});render();});
 }
 return factoryCache.get(path);
}
const hours=h=>h==null?'–':h<48?`${h}h`:`${Math.round(h/24)}d`;
/* Factory charts. Each card leads with one number, its change against the period before, one chart and one line on
   what it means. Charts build in once when a window's data first shows; the page re-renders often, so each render
   passes the time since then (--el) and an animation carries on from where it was instead of starting again. */
const FX_KIND={ci:['CI','var(--sapphire)'],review:['Review','var(--amethyst)'],conflict:['Conflict','var(--ruby)'],e2e:['E2E','var(--topaz)'],local:['Local review','var(--emerald)'],default:['Other','var(--muted)']};
const fxPlay={key:''},fxSeen=new Map();
// Each card and panel plays its entrance once, when it first scrolls into view; data-at keeps it on the wall clock
// across the full re-renders that follow.
const fxB=name=>{const at=fxSeen.get(name),el=at==null?0:Date.now()-at;
 return {c:at==null?'fx-wait':el<3000?'fx-play':'',a:`data-fx="${name}"${at!=null?` data-at="${at}"`:''}`,s:`--el:${el}ms;`};};
const fxD=ms=>`--d:${Math.round(ms)}ms`;
const fxEase=x=>x>=1?1:1-Math.pow(2,-10*x);
function fxNum(v,{dp=0,pre='',suf='',d=0}={}){
 if(v==null||!Number.isFinite(Number(v)))return '–';
 const n=Number(v);
 return `<span class="fx-num" data-to="${n}" data-dp="${dp}" data-pre="${esc(pre)}" data-suf="${esc(suf)}" data-d="${d}">${esc(pre)}${n.toFixed(dp)}${esc(suf)}</span>`;
}
function fxDelta(cur,prev,{invert=false,points=false}={}){
 if(cur==null||prev==null||!Number.isFinite(cur)||!Number.isFinite(prev))return '';
 const v=points?cur-prev:prev?100*(cur-prev)/Math.abs(prev):null;if(v==null||Math.abs(v)<0.05)return v==null?'':'<span class="fx-delta is-flat">no change</span>';
 const good=invert?v<0:v>0;return `<span class="fx-delta fx-pop ${good?'is-good':'is-bad'}" style="${fxD(500)}" title="Against the period before">${v>0?'▲':'▼'} ${Math.abs(v).toFixed(points?0:1)}${points?' pts':'%'}</span>`;
}
const fxInsight=text=>text?`<p class="fx-insight fx-rise" style="${fxD(700)}"><b>Insight</b> ${text}</p>`:'';
// The factory file as rows a person reads: what each setting does right now, not its JSON.
function fxSettings(c,names){
 const on=v=>v?'on':'off',dollars=v=>`$${v}`;
 const route=k=>{const r={...(c.routing?.default||{}),...(c.routing?.[k]||{})};return [r.model,r.effort].filter(Boolean).join(' ')||'the agent\'s own default';};
 const prices=Object.entries(c.prices||{}).map(([m,p])=>`${m==='*'?'Any model':esc(m)}: ${dollars(p.input)} in, ${dollars(p.cachedInput)} cached, ${dollars(p.output)} out`).join(' · ');
 const cp=c.compute||{},judge=c.scorers?.judge||{},rules=c.scorers?.rules||[];
 const rows=[
  ['Round cap',`At most ${plural(c.rounds?.max??12,'repair round')} per Goal run, one agent taking turns${c.rounds?.perDay?`, ${plural(c.rounds.perDay,'round')} a day`:''}`],
  ['Effort by round',['ci','review','conflict','e2e','local'].map(k=>`${FX_KIND[k][0]}: ${esc(route(k))}`).join(' · ')],
  ['Prices',prices?`${prices}, per million tokens`:'None set, so costs read as unmeasured'],
  ['Compute',`${cp.priority==='normal'?'Normal':cp.priority==='background'?'Background':'Low'} priority · up to ${plural(cp.maxAgents??2,'agent')} at once · ${cp.remote?`remote machine ${esc(cp.remote.host)}`:'this machine'}`],
  ['Scorers',`${rules.length?rules.map(r=>esc(names[r]||r)).join(' · '):'None'} · model judge ${judge.enabled?`on, ${Math.round(100*(judge.sample||0))}% of runs, at most ${judge.maxRuns}`:'off'}`],
  ['Lanes',`Own repos: ${c.lane?.own?.auto?'launch continuously':'auto launch off'}, ${c.lane?.own?.rfrPerDay??20} ready a day, at most ${c.lane?.own?.open??10} open · Upstream: ${c.lane?.upstream?.auto?(c.lane?.upstream?.quickOnly??true)?'quick wins':'any ready issue':'auto launch off'}, ${c.lane?.upstream?.rfrPerDay??5} ready a day, within each project's limit${c.lane?.upstream?.exclude?.length?`, never ${esc(c.lane.upstream.exclude.join(', '))}`:''}`],
  ['Self-improvement',`After each landed PR ${on(c.improve?.afterLand)} · weekly pass ${on(c.improve?.weekly)} · adapter pruning ${on(c.improve?.prune??c.improve?.weekly)}`],
  ['Benchmark',(c.benchmark?.configs||[]).map(x=>{const how=[x.model,x.effort].filter(Boolean).join(' ');return `${esc(x.name)}${how&&how!==x.name?` <small>${esc(how)}</small>`:''}`;}).join(' · ')||'No configurations']
 ];
 return `<dl class="fx-settings">${rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}
function fxCard({title,head='',caption='',chart='',insight='',cls='',d=0}){const b=fxB(title);
 return `<section class="fx-card fx-rise ${cls} ${b.c}" ${b.a} style="${b.s}${fxD(d)}"><header><h3>${esc(title)}</h3></header><div class="fx-head">${head}</div>${caption?`<p class="fx-caption">${caption}</p>`:''}<div class="fx-chart-box">${chart}</div>${fxInsight(insight)}</section>`;
}
// A half circle of blocks for a rate from 0 to 1.
function fxGauge(rate,color='var(--emerald)',blocks=18){
 const r=80,cx=100,cy=96,step=180/blocks,gap=2.4,filled=Math.round(Math.max(0,Math.min(1,rate||0))*blocks);
 const p=(a,rad)=>{const x=((180-a)*Math.PI)/180;return `${(cx+rad*Math.cos(x)).toFixed(2)} ${(cy-rad*Math.sin(x)).toFixed(2)}`;};
 const arc=(a,b)=>`M ${p(a,r)} A ${r} ${r} 0 0 1 ${p(b,r)} L ${p(b,r-22)} A ${r-22} ${r-22} 0 0 0 ${p(a,r-22)} Z`;
 return `<svg class="fx-gauge" viewBox="0 0 200 104" aria-hidden="true">${Array.from({length:blocks},(_,i)=>`<path class="fx-pop" style="${fxD(i*40)};fill:${i<filled?color:'var(--muted-soft)'};opacity:${i<filled?(0.5+0.5*(i+1)/Math.max(1,filled)).toFixed(2):1}" d="${arc(i*step+gap/2,(i+1)*step-gap/2)}"/>`).join('')}</svg>`;
}
// One bar split by kind, each part as wide as its share and growing in turn. The labels sit in a legend below, so a
// small share never squeezes its name.
function fxShare(rows){
 const data=rows.filter(r=>r.value>0),sum=data.reduce((s,r)=>s+r.value,0);if(!sum)return '<p class="hint">Nothing in this window.</p>';
 const pct=r=>Math.round(100*r.value/sum),tip=r=>esc(`${r.name}: ${r.value} (${pct(r)}%)`);
 const bar=data.map((r,i)=>`<i class="fx-grow-x" style="${fxD(200+i*140)};flex:${r.value} 1 0;--c:${r.color}" title="${tip(r)}"></i>`).join('');
 const legend=data.map((r,i)=>`<li class="fx-rise" style="${fxD(150+i*120)};--c:${r.color}" title="${tip(r)}"><i></i><small>${esc(r.name)}</small><strong>${fxNum(pct(r),{suf:'%',d:150+i*120})}</strong><span>${esc(r.hint??r.value)}</span></li>`).join('');
 return `<div class="fx-share">${bar}</div><ul class="fx-share-legend">${legend}</ul>`;
}
// Horizontal bars, largest first.
function fxRanked(rows,fmt){
 const max=Math.max(1e-9,...rows.map(r=>r.value));
 return `<ol class="fx-ranked">${rows.map((r,i)=>`<li class="fx-rise" style="${fxD(i*70)}"><span class="fx-rank">${i+1}</span><span class="fx-ranked-label">${r.label}</span><span class="fx-ranked-track"><i class="fx-grow-x" style="${fxD(120+i*70)};width:${(100*r.value/max).toFixed(1)}%${r.color?`;background:${r.color}`:''}"></i></span><b>${esc(fmt(r.value))}</b></li>`).join('')}</ol>`;
}
// One bar per row, longest first, each in its own colour with its share of the total at the end.
function fxBars(rows){
 const data=rows.filter(r=>r.value>0).sort((a,b)=>b.value-a.value),max=Math.max(1,...data.map(r=>r.value)),sum=data.reduce((s,r)=>s+r.value,0);
 if(!data.length)return '<p class="hint">Nothing in this window.</p>';
 return `<ol class="fx-bars">${data.map((r,i)=>`<li class="fx-rise" style="${fxD(i*80)};--c:${r.color}" title="${esc(`${r.name}: ${r.value}`)}"><span class="fx-bars-label">${esc(r.name)}</span><span class="fx-bars-track"><i class="fx-grow-x" style="${fxD(150+i*80)};width:${(100*r.value/max).toFixed(1)}%"></i></span><strong>${fxNum(r.value,{d:150+i*80})}</strong><small>${esc(r.hint||'')} · ${Math.round(100*r.value/sum)}%</small></li>`).join('')}</ol>`;
}
// Columns of stacked kinds, one per week.
function fxStack(weeks){
 const max=Math.max(1,...weeks.map(w=>w.rounds)),kinds=Object.keys(FX_KIND);
 return `<div class="fx-stack">${weeks.map((w,i)=>{let below=0;const segs=kinds.filter(k=>w.kinds?.[k]).map(k=>{const h=100*w.kinds[k]/max,s=`<i class="fx-grow-y" title="${esc(`${FX_KIND[k][0]}: ${w.kinds[k]}`)}" style="${fxD(i*90+below*4)};bottom:${below.toFixed(2)}%;height:${h.toFixed(2)}%;background:${FX_KIND[k][1]}"></i>`;below+=h;return s;}).join('');
  return `<div class="fx-col"><div class="fx-col-bar">${segs}<b class="fx-rise" style="${fxD(400+i*90)};bottom:calc(${below.toFixed(2)}% + 4px)">${w.rounds}</b></div><small>${esc(new Date(w.week+'T00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}))}</small><span>${w.ready} ready · ${w.merged} merged</span></div>`;}).join('')}</div>
  <div class="fx-legend">${kinds.filter(k=>weeks.some(w=>w.kinds?.[k])).map(k=>`<span><i style="background:${FX_KIND[k][1]}"></i>${FX_KIND[k][0]}</span>`).join('')}</div>`;
}
// Lollipops for a value per week, the best one marked.
function fxLolli(points,fmt,{best='min'}={}){
 const vals=points.map(p=>p.value).filter(v=>v!=null),max=Math.max(1e-9,...vals),pick=vals.length?(best==='min'?Math.min(...vals):Math.max(...vals)):null;
 return `<div class="fx-lolli">${points.map((p,i)=>p.value==null?`<div class="fx-lolli-col is-empty"><small>${esc(p.label)}</small></div>`:`<div class="fx-lolli-col${p.value===pick?' is-best':''}" title="${esc(`${p.label}: ${fmt(p.value)}`)}"><div class="fx-lolli-track"><i class="fx-grow-y" style="${fxD(i*80)};height:${(100*p.value/max).toFixed(1)}%"></i><b class="fx-pop" style="${fxD(300+i*80)};bottom:${(100*p.value/max).toFixed(1)}%"></b></div><span class="fx-rise" style="${fxD(400+i*80)}">${esc(fmt(p.value))}</span><small>${esc(p.label)}</small></div>`).join('')}</div>`;
}
const fxTok=v=>v==null?'–':v>=1e9?`${(v/1e9).toFixed(1)}B`:v>=1e6?`${(v/1e6).toFixed(1)}M`:v>=1e3?`${Math.round(v/1e3)}K`:String(v);
// A cell tinted by where its value sits between the window's lowest and highest.
const fxHeat=(v,max,c,text)=>v==null?'<td class="fx-heat is-empty">–</td>':`<td class="fx-heat" style="--c:${c};--a:${Math.round(8+52*Math.min(1,v/Math.max(1e-9,max)))}%">${text}</td>`;
const fxKindBar=k=>{const sum=Object.values(k||{}).reduce((s,n)=>s+n,0);return sum?`<span class="fx-kindbar" title="${esc(Object.entries(k).map(([x,n])=>`${FX_KIND[x]?.[0]||x} ${n}`).join(', '))}">${Object.keys(FX_KIND).filter(x=>k[x]).map(x=>`<i style="flex:${k[x]};background:${FX_KIND[x][1]}"></i>`).join('')}</span>`:'';};
let fxFrame=0;
let fxSeenObs=null,fxGoneObs=null;
/* A card or panel builds in each time it comes into view: when the page opens, as it is scrolled to, again after it
   has left the screen entirely, and when a recording starts, so the video shows what a person scrolling would see. */
function factoryMount(){
 fxSeenObs?.disconnect();fxGoneObs?.disconnect();fxSeenObs=fxGoneObs=null;
 const all=[...app.querySelectorAll('[data-fx]')];
 if(!all.length){fxPlay.key='';return;}
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const show=el=>{const at=Date.now();fxSeen.set(el.dataset.fx,at);el.dataset.at=at;el.style.setProperty('--el','0ms');el.classList.replace('fx-wait','fx-play');tween();};
 const hide=el=>{fxSeen.delete(el.dataset.fx);delete el.dataset.at;el.classList.remove('fx-play');el.classList.add('fx-wait');};
 if(still){all.filter(el=>el.classList.contains('fx-wait')).forEach(show);tween();return;}
 // Showing waits until a part is partly on the screen; resetting waits until it is off the screen altogether.
 fxSeenObs=new IntersectionObserver(es=>{for(const x of es)if(x.intersectionRatio>=.15&&x.target.classList.contains('fx-wait'))show(x.target);},{threshold:.15});
 fxGoneObs=new IntersectionObserver(es=>{for(const x of es)if(!x.isIntersecting&&!x.target.classList.contains('fx-wait'))hide(x.target);});
 all.forEach(el=>{fxSeenObs.observe(el);fxGoneObs.observe(el);});
 tween();
}
new MutationObserver(()=>{if(!document.documentElement.hasAttribute('data-orbit-recording')||ui.page!=='factory')return;
 fxSeen.clear();for(const el of app.querySelectorAll('[data-fx]')){delete el.dataset.at;el.classList.remove('fx-play');el.classList.add('fx-wait');}
 factoryMount();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-orbit-recording']});
function tween(){
 if(fxFrame)return;
 const step=()=>{fxFrame=0;let busy=false;const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  for(const el of app.querySelectorAll('[data-fx] .fx-num')){const box=el.closest('[data-fx]'),to=Number(el.dataset.to),dp=Number(el.dataset.dp);
   // A part waiting off screen keeps its real number, for copying and screen readers; it counts up only as it plays.
   const k=still||!box.dataset.at?1:(Date.now()-Number(box.dataset.at)-Number(el.dataset.d||0))/1400;
   if(k<1)busy=busy||!!box.dataset.at;el.textContent=`${el.dataset.pre}${(to*fxEase(Math.max(0,k))).toFixed(dp)}${el.dataset.suf}`;}
  if(busy)fxFrame=requestAnimationFrame(step);};
 step();
}
// Self-improvement: what it applied, what the weekly pass will try next, and what waits for a person, by time saved.
const fxMins=m=>m>=60?`${Math.floor(m/60)}h${m%60?` ${Math.round(m%60)}m`:''}`:`${Math.round(m)}m`;
function fxRing(frac,label,sub,c='var(--emerald)'){const r=34,len=2*Math.PI*r,f=Math.max(0,Math.min(1,frac));
 return `<div class="fx-ring" style="--c:${c}"><svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${r}" class="fx-ring-track"/><circle cx="42" cy="42" r="${r}" class="fx-ring-fill fx-ring-draw" style="--len:${len.toFixed(1)};--off:${(len*(1-f)).toFixed(1)}"/></svg><div><strong>${label}</strong><small>${sub}</small></div></div>`;}
function fxImprove(im,p,panel){
 const pr=n=>p?`<a href="https://github.com/${esc(p.repo)}/pull/${n}" target="_blank" rel="noreferrer">#${n}</a>`:`#${n}`;
 const applied=im.runs.filter(r=>r.kind==='self-apply'&&r.status==='completed'),fixes=applied.reduce((s,r)=>s+(r.fixes||0),0);
 const byProblem=new Map();for(const x of im.recurring){const k=x.problem.trim().toLowerCase(),o=byProblem.get(k);if(o){o.n++;if(!o.evidence.includes(x.evidence))o.evidence.push(x.evidence);}else byProblem.set(k,{...x,n:1,evidence:[x.evidence]});}
 const weekly=[...byProblem.values()].sort((a,b)=>b.n-a.n);
 const top=im.engine.filter(x=>x.savesMins).slice(0,8),rest=im.engine.filter(x=>!top.includes(x));
 const saved=im.engine.reduce((s,x)=>s+(x.savesMins||0),0),maxSave=Math.max(1,...im.engine.map(x=>x.savesMins||0));
 const WEEK=7*864e5,since=im.weeklyAt?Date.now()-Date.parse(im.weeklyAt):null,left=since==null?null:Math.max(0,WEEK-since);
 const lib=weekly.filter(x=>x.fix==='library').length;
 const stats=`<div class="fx-imp-stats">
  <div class="fx-stat fx-rise" style="${fxD(0)}"><small>Fixes applied</small><strong>${fxNum(fixes)}</strong><span>${plural(applied.length,'signed local commit')}, never pushed</span></div>
  <div class="fx-stat fx-rise" style="${fxD(90)}"><small>Next weekly pass</small>${im.weekly?fxRing(left==null?1:1-left/WEEK,left==null?'Due':left<864e5?'Today':`${Math.ceil(left/864e5)}d`,`${plural(weekly.length,'fix','fixes')} queued`,'var(--sapphire)'):'<strong>Off</strong><span>Turn on improve.weekly</span>'}${weekly.length?`<span class="fx-split"><i style="flex:${lib}"></i><i style="flex:${weekly.length-lib}"></i></span><span>${lib} library · ${weekly.length-lib} project</span>`:''}</div>
  <div class="fx-stat fx-rise" style="${fxD(180)}"><small>Engine fixes would save</small><strong>${fxNum(Math.round(saved/60),{suf:'h'})}</strong><span>${plural(im.engine.length,'fix','fixes')} waiting for you</span></div>
 </div>`;
 const engine=im.engine.length?`<div class="fx-imp-col"><h4>Engine fixes waiting for you <small>never applied on their own · pick them from the PR's Self-improve</small></h4><ol class="fx-save">${top.map((x,i)=>`<li class="fx-rise" style="${fxD(150+i*60)}"><details><summary><span class="fx-save-pr">${pr(x.pr)}</span><span class="fx-save-what" title="${esc(x.problem)}">${esc(x.problem)}</span><span class="fx-save-track"><i class="fx-grow-x" style="${fxD(250+i*60)};width:${(100*(x.savesMins||0)/maxSave).toFixed(1)}%"></i></span><b>${x.savesMins?fxMins(x.savesMins):'–'}</b></summary><p>${esc(x.proposal)}</p></details></li>`).join('')}</ol>${rest.length?`<details class="fx-save-more"><summary>${plural(rest.length,'more engine fix','more engine fixes')}${rest.some(x=>!x.savesMins)?', some without a time estimate':''}</summary><ul>${rest.map(x=>`<li>${pr(x.pr)} ${esc(x.problem)}${x.savesMins?` <small>${fxMins(x.savesMins)}</small>`:''}</li>`).join('')}</ul></details>`:''}</div>`:'';
 const queue=weekly.length?`<div class="fx-imp-col"><h4>Next weekly pass <small>library and project fixes that came up on more than one PR</small></h4><ul class="fx-queue">${weekly.map((x,i)=>`<li class="fx-rise is-${x.fix}" style="${fxD(150+i*60)}" title="${esc(x.proposal)}"><header><span class="fx-chip">${esc(x.fix)}</span>${x.n>1?`<span class="fx-times">×${x.n}</span>`:''}${x.file?`<code>${esc(x.file.split('/').pop())}</code>`:''}</header><strong>${esc(x.problem)}</strong><small>${esc(x.evidence.join(' · '))}</small></li>`).join('')}</ul></div>`:'';
 const t0=Math.min(Date.now()-864e5,...im.runs.map(r=>Date.parse(r.startedAt)||Date.now())),span=Math.max(1,Date.now()-t0);
 const TONE={completed:'var(--emerald)',running:'var(--amethyst)',failed:'var(--ruby)'};
 const runs=im.runs.length?`<div class="fx-imp-runs"><h4>Runs</h4><div class="fx-tl"><span class="fx-tl-line fx-grow-x" style="${fxD(100)}"></span>${im.runs.map((r,i)=>`<i class="fx-tl-dot fx-pop" style="${fxD(300+i*70)};left:${(100*((Date.parse(r.startedAt)||Date.now())-t0)/span).toFixed(1)}%;--c:${TONE[r.status]||'var(--muted)'};--s:${8+Math.min(10,r.fixes||0)}px" title="${esc(`${r.kind==='self-apply'?`Applied ${plural(r.fixes,'fix','fixes')}`:'Self-improve'} ${r.prs.map(n=>'#'+n).join(', ')} · ${r.auto==='weekly'?'weekly':'after landing'} · ${dayLabel(r.startedAt)} · ${r.status}${r.error?` · ${r.error.slice(0,140)}`:''}`)}"></i>`).join('')}</div><div class="fx-tl-axis"><small>${esc(dayLabel(new Date(t0).toISOString()))}</small><small>now</small></div></div>`:'';
 const head=`<header class="panel-head"><h3>Self-improvement</h3><small>After each landed PR ${im.afterLand?'on':'off'} · Weekly ${im.weekly?'on':'off'}${im.weeklyAt?`, last ${esc(dayLabel(im.weeklyAt))}`:''}${im.error?` · last problem: ${esc(im.error)}`:''}</small></header>`;
 return `${panel('improve')}${head}<div class="fx-imp">${stats}${engine||queue?`<div class="fx-imp-cols">${engine}${queue}</div>`:''}${runs}${!im.afterLand?'<p class="hint">Turn on improve.afterLand in the settings file to improve after each landed PR.</p>':''}</div></section>`;
}
// Project memory: the facts runs left for the next one, what the weekly pass did, and the guidance it proposed.
function fxMemory(mem,p,panel){
 const facts=[...(mem.facts||[])].sort((a,b)=>(Date.parse(b.at)||0)-(Date.parse(a.at)||0)),x=mem.tidy,props=mem.proposals||[];
 const head=`<header class="panel-head"><h3>Project memory</h3><small>${mem.on?`${plural(facts.length,'fact')} every run reads first${x?` · last tidied ${esc(dayLabel(x.at))}: ${x.merged} merged, ${x.dropped} dropped`:''}`:'Off · turn on memory.use in the settings file'}</small></header>`;
 const list=facts.length?`<ul class="fx-memory">${facts.map(f=>`<li><span>${esc(f.fact)}${f.evidence?` <small>${esc(f.evidence)}</small>`:''}</span><small>${f.seen>1?`×${f.seen} · `:''}${esc(dayLabel(f.at))}</small><button type="button" class="link-button" data-do="memoryForget" data-id="${esc(f.id)}" aria-label="Forget this fact">Forget</button></li>`).join('')}</ul>`:'<p class="hint pad">No facts yet. Runs add durable facts about this project here as they finish: a check that flakes, a setup step a build needs, how reviewers want changes.</p>';
 const proposals=props.length?`<div class="fx-imp-col"><h4>Guidance the weekly pass proposed <small>applied as one signed local commit, never pushed</small></h4><ul class="fx-queue">${props.map((q,i)=>`<li class="is-${esc(q.fix)}" title="${esc(q.proposal)}"><header><span class="fx-chip">${esc(q.fix)}</span>${q.file?`<code>${esc(q.file.split('/').pop())}</code>`:''}</header><strong>${esc(q.problem)}</strong><small>${esc(q.proposal)}</small><p><button type="button" class="button ghost" data-do="memoryApply" data-i="${i}"${mem.anchor?'':` disabled title="Self-apply needs a landed PR on this project"`}>Apply</button> <button type="button" class="link-button" data-do="memoryDismiss" data-i="${i}">Dismiss</button></p></li>`).join('')}</ul></div>`:'';
 const tidy=facts.length?`<p>${mem.tidying?'Tidying now…':`<button type="button" class="button ghost" data-do="memoryTidy">Tidy now</button> <small>A read-only agent turn merges duplicates and drops stale facts. It runs on its own once a week from 8 facts.</small>`}</p>`:'';
 return `${panel('memory')}${head}<div class="fx-compute">${list}${tidy}${proposals}</div></section>`;
}
// Scheduled runs for the project: what runs when, what each time did, and a pause switch.
const SCHED_KINDS=[['status','Status refresh'],['triage','Issue triage'],['repair','Repair open PRs'],['review','Launch next issue']],WEEKDAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const MONITOR_STATES={'needs-you':['Needs you','amber'],stalled:['Stalled','red'],working:['Moving','purple'],waiting:['Waiting','muted'],held:['Held','muted'],landed:['Landed','green'],closed:['Closed','muted']};
/* Who a waiting PR waits on. Every wait is outside Warp Speed: people on GitHub, CI still running, or another PR. */
const WAIT_ON={reviewers:'reviewers',reviewer:'reviewers','':'reviewers',maintainer:'maintainers',ci:'CI to finish',upstream:'another PR'};
// Ready for review as GitHub shows it now: open, out of draft, every check finished and none failed.
function nudgeReady(pr){
 if(!pr||pr.state!=='OPEN'||pr.isDraft)return false;
 if(needsYou(pr)||['stalled','held','needs-you'].includes(state.monitor?.prs?.[pr.id]?.state))return false;
 // A readiness read of this head decides; the rollup only stands in when there is none.
 if(pr.readiness?.head===pr.headRefOid)return prReady(pr);
 const checks=pr.statusCheckRollup||[];
 return checks.length>0&&checks.every(c=>{const s=String(c.conclusion||c.state||'').toUpperCase();
  return (c.status?String(c.status).toUpperCase()==='COMPLETED':!['','PENDING','EXPECTED'].includes(s))&&!['FAILURE','ERROR','TIMED_OUT','CANCELLED','ACTION_REQUIRED','STARTUP_FAILURE'].includes(s);});
}
/* The Shepherd page's sections, in the order the work flows: progress first, then what Shepherd is acting on, then waits. */
const NUDGE_SECTIONS=[
 ['ready','Ready for review','Out of draft with every check passing. Progress made; reviewers have the next step.'],
 ['working','Moving','A Warp Speed agent is working on it now.'],
 ['stalled','Stalled','Nothing is moving it. Shepherd diagnoses it and starts an agent.'],
 ['waiting','Waiting on others','Outside Warp Speed: reviewers, maintainers, CI still running, or another PR.'],
 ['held','Held','Inside Warp Speed: you stopped it, or its run budget is used for today.'],
 ['landed','Landed','Shepherd\'s work on it is over.']];
const shepherdPaused=q=>Boolean(q&&(state.monitor?.pausedProjects||[]).includes(q.id));
function shepherdPause(p=project()){
 if(!p)return '';const on=shepherdPaused(p);
 return `<button type="button" class="button ${on?'primary':'amber'} compact" data-do="shepherdPause" data-id="${esc(p.id)}" data-paused="${on?'':'1'}" title="${esc(on?`Shepherd ${p.name}'s PRs again`:`Stop Shepherd reading and restarting ${p.name}'s PRs`)}">${icon(on?'play':'pause')}${on?'Resume':'Pause'}</button>`;
}
function monitorWorkspace(){
 const m=state.monitor||{prs:{},log:[]},order=Object.keys(MONITOR_STATES),week=7*864e5;
 const projectName=repo=>state.projects?.find(p=>p.repo===repo&&!p.branchOf)?.name||String(repo||'').split('/').pop();
 const p=project();
 const rows=Object.entries(m.prs||{}).map(([id,e])=>{const pr=state.prs.find(x=>x.id===id),q=pr&&projectOf(pr);return {id,...e,pr,q,ready:!['working','landed','closed'].includes(e.state)&&nudgeReady(pr)};})
  .filter(e=>e.state!=='closed'&&(!e.done||Date.now()-Date.parse(e.seenAt||0)<week)&&(!p||(e.q?e.q.id===p.id:e.repo===p.repo))).sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state)||(b.number||0)-(a.number||0));
 const when=at=>at?`${dayLabel(at)} ${clock(at)}`:'';
 const drafts=(d=>d.length?`<div class="mon-drafts"><h4>${icon('message')} Ready two days, no review yet. Edit and post as your comment.</h4>${d.map(e=>`<div class="mon-draft"><button type="button" class="link-button mon-pr" data-do="nudgeJourney" data-id="${esc(e.id)}"><b>${esc(projectName(e.repo))} #${e.number}</b> <span class="mon-title">${esc(String(e.title||'').slice(0,90))}</span></button><textarea class="field" rows="3" id="mon-draft-${esc(e.id)}" aria-label="Your review request for #${e.number}">${esc(e.pingDraft.text)}</textarea><div class="row-actions"><button type="button" class="button primary small" data-do="nudgePost" data-id="${esc(e.id)}">${icon('message')}Post my comment</button></div></div>`).join('')}</div>`:'')(rows.filter(e=>e.pingDraft&&!e.done));
 const readyN=rows.filter(r=>r.ready).length;
 const tally=(readyN?badge(`${readyN} ready for review`,'green'):'')+order.map(s=>[s,rows.filter(r=>r.state===s&&!r.ready).length]).filter(([,n])=>n).map(([s,n])=>badge(`${n} ${MONITOR_STATES[s][0].toLowerCase()}`,MONITOR_STATES[s][1])).join('');
 const row=e=>{const [label,tone]=MONITOR_STATES[e.state]||[e.state,'muted'],last=(e.nudges||[]).at(-1);
  return `<tr><td class="mon-name">${esc(projectName(e.repo))}</td>
   <td><button type="button" class="link-button mon-pr" data-do="nudgeJourney" data-id="${esc(e.id)}" title="Open this PR's Journey"><b>#${e.number}</b> <span class="mon-title">${esc(String(e.title||'').slice(0,90))}</span></button></td>
   <td>${shepherdPaused(e.q)?badge('Paused','muted'):e.diagnosing?badge('Diagnosing','purple'):e.ready?badge('Ready for review','green'):e.state==='waiting'?badge(`Waiting on ${WAIT_ON[e.owner||'']||e.owner}`,'muted'):badge(label,tone)}${(pt=>pt?`<br><span class="nudge-points${pt>0?' is-earned':' is-spent'}">${pt>0?'+':'−'}${Math.abs(pt)} pts</span>`:'')((e.nudges||[]).reduce((a,n)=>a+(nudgePoints(n)||0),0))}</td>
   <td class="mon-why">${esc(e.reason||'')}${e.hold?`<br><small class="muted">${esc(e.hold)}${e.retryAt?` Eligible again: ${esc(when(e.retryAt))}.`:''}</small>`:''}</td>
   <td>${(e.nudges||[]).length?`${e.nudges.length}<br><small class="muted">${esc(when(last.at))}</small>${last.outcome?`<br><small class="${last.outcome.win?'mon-win':'muted'}">${esc(last.outcome.text)}</small>`:''}`:'–'}${e.pings?.length?`<br><small class="muted">Asked for review ${esc(when(e.pings.at(-1).at))}</small>`:''}</td></tr>`;};
 return `<section class="panel mon-panel"><header class="panel-head mon-head"><h3><span class="jl-live-dot${m.checking?'':' is-idle'}" aria-label="${m.checking?'Checking':'On'}"></span>Shepherd</h3><small>Every 10 min${m.lastTickAt?` · last ${esc(clock(m.lastTickAt))}`:''}</small><span class="toolbar"><button type="button" class="button ghost small" data-do="monitorRestart" title="Forget every wait and hold, and read every open PR now">${icon('refresh')}Restart</button></span></header>
  ${m.error?`<div class="callout topaz" role="alert">${icon('alert')}<div><strong>Shepherd could not continue</strong><p>${esc(m.error)}</p></div></div>`:''}${shepherdPaused(p)?`<div class="callout topaz" role="status">${icon('pause')}<div><strong>Shepherd is paused for ${esc(p.name)}</strong><p>Its PRs are not read, restarted or pinged until you resume.</p></div></div>`:''}${shepherdTiles(p)}${nudgeBoard(m,p)}${drafts}${rows.length?`<div class="mon-prs"><div class="mon-prs-bar">${tally}<button type="button" class="button ghost small" data-do="nudgeShot" data-shot-hide title="Copy a picture of these PRs">${icon('camera')}Screenshot</button></div>${NUDGE_SECTIONS.map(([k,title,meaning])=>{const xs=rows.filter(e=>k==='ready'?e.ready:!e.ready&&(e.state===k||k==='stalled'&&e.state==='needs-you'));
   return xs.length?`<section class="mon-section mon-${k}"><h4 title="${esc(meaning)}">${esc(title)} <span class="count">${xs.length}</span></h4><div class="table-scroll"><table class="data-table mon-table"><thead><tr><th>Project</th><th>Pull request</th><th>State</th><th>Why</th><th>Restarts</th></tr></thead><tbody>${xs.map(row).join('')}</tbody></table></div></section>`:'';}).join('')}</div>`:'<p class="hint pad">No PRs yet; the first check runs shortly.</p>'}
</section>`;
}
function fxSchedules(p,panel){
 const mine=(state.schedules||[]).filter(s=>s.projectId===p.id),f={kind:ui.schedKind||'status',every:ui.schedEvery||'day',at:ui.schedAt||'09:00',day:ui.schedDay??'1',hours:ui.schedHours||'6',publish:ui.schedPublish||'no'};
 const what=h=>[h.pr&&`#${h.pr}`,h.asked&&`asked ${h.asked.join(', ')} to review`,h.triage&&'triaging for the next issue',h.issue&&`started #${h.issue.split('/').pop()}`].filter(Boolean).join(' · ');
 const past=h=>{const run=h.runId&&state.runs.find(r=>r.id===h.runId),[label,tone]=run?run.status==='running'?['Running','purple']:runState(run):h.asked?['Reviewers requested','green']:h.waiting?[h.error==='No free slots'?'Waiting for a free PR slot':/^Waiting for/.test(h.error||'')?h.error:'Waiting for a free agent','amber']:['Did not start','red'];
  return `<li title="${esc(h.error||'')}">${gemDot(tone)}<span>${esc(dayLabel(h.at))} ${esc(clock(h.at))}</span><small>${esc(label)}${what(h)?` · ${esc(what(h))}`:''}${h.now?' · run by hand':''}${h.error&&!run&&!h.waiting?` · ${esc(h.error.slice(0,120))}`:''}</small></li>`;};
 const rows=mine.length?`<ul class="fx-schedules">${mine.map(s=>`<li class="${s.paused?'is-paused':''}"><header><strong>${esc(s.kind==='review'?'Launch next issue':s.label)}${s.publish&&s.kind!=='review'?' <small>pushes fixes</small>':''}</strong><span>${esc(s.kind==='review'?'When a PR is ready for review':s.when)}</span><small>${s.paused?'Paused':s.kind==='review'?`Reviewers: ${esc((s.reviewers||[]).join(', '))}`:`Next ${esc(dayLabel(s.nextAt))} ${esc(clock(s.nextAt))}`}</small>
   <span class="toolbar"><button type="button" class="button ghost small" data-do="schedAct" data-id="${esc(s.id)}" data-act="${s.paused?'resume':'pause'}">${s.paused?'Resume':'Pause'}</button><button type="button" class="button ghost small" data-do="schedAct" data-id="${esc(s.id)}" data-act="run">Run now</button><button type="button" class="link-button" data-do="schedAct" data-id="${esc(s.id)}" data-act="delete">${ui.schedConfirm===s.id?'Delete it and its history':'Delete'}</button></span></header>
   ${s.history.length?`<ol class="fx-sched-history">${[...s.history].reverse().slice(0,5).map(past).join('')}</ol>`:'<p class="hint">Not run yet.</p>'}</li>`).join('')}</ul>`:'<p class="hint pad">Nothing scheduled yet.</p>';
 const pick=(key,label,value,options)=>`<div><span>${esc(label)}</span>${themedPick({id:`sched-${key}`,change:'schedPick',label,value,options:options.map(([v,l])=>({value:v,label:l}))})}</div>`;
 const review=f.kind==='review',rule=mine.find(s=>s.kind==='review');
 const form=`<div class="fx-sched-form">${pick('kind','Run',f.kind,SCHED_KINDS)}${review?`<label><span>Reviewers</span><input class="field" id="sched-reviewers" placeholder="login, login" value="${esc(ui.schedReviewers??repoReviewers(p.repo).join(', '))}" data-input="schedReviewers"></label>`:pick('every','How often',f.every,[['day','Every day'],['week','Every week'],['hours','Every few hours']])}
  ${review?'':f.every==='hours'?`<label><span>Hours</span><input class="field" id="sched-hours" type="number" min="1" max="168" value="${esc(f.hours)}" data-input="schedHours"></label>`:`${f.every==='week'?pick('day','Day',f.day,WEEKDAYS.map((d,i)=>[String(i),d])):''}<label><span>At</span><input class="field" id="sched-at" type="time" value="${esc(f.at)}" data-input="schedAt"></label>`}
  ${f.kind==='repair'?pick('publish','Push fixes',f.publish,[['no','No, leave them local'],['yes','Yes, push and update the PR']]):''}
  <button type="button" class="button primary" data-do="schedAdd"${review&&rule?` data-id="${esc(rule.id)}"`:''}>${review?rule?'Save reviewers':'Add rule':'Add schedule'}</button></div>
  ${review?`<p class="hint">PR ready → ask these reviewers → launch the next issue.</p>`:''}`;
 return `${panel('schedules')}<header class="panel-head fx-sched-head"><h3>Schedules and rules</h3><small>${(n=>`${plural(mine.length-n,'schedule')}${n?` · ${plural(n,'rule')}`:''}`)(mine.filter(s=>s.kind==='review').length)}</small></header><div class="fx-compute">${rows}${form}</div></section>`;
}
function factoryPage(){
 if(!loaded)return loadingBlock('Loading Tokenomics…');
 const accountQuota=factoryData('/api/quota')?.data;
 const p=project(),money=true,q=p?`project=${encodeURIComponent(p.id)}`:'',m=factoryData(`/api/factory/metrics?${q}&days=${ui.factoryDays}`),f=factoryData(`/api/factory?${q}`);
 const head=pageHeader('Tokenomics','Account usage and the cost of getting PRs ready for review.');
 const accounts=providerBudgetCards(accountQuota);
 const days=`<section class="project-tokenomics" aria-label="Project metrics"><header class="project-tokenomics-head"><h2>Project metrics</h2><div class="toolbar">${projectSelect('factory-project')}${segmented('factoryDays',[[7,'7 days'],[28,'28 days'],[90,'90 days']],ui.factoryDays)}</div></header>`;
 if(!m?.data)return head+accounts+days+(m?.error?`<p class="hint pad">${esc(m.error)}</p>`:loadingBlock('Reading runs…'))+'</section>';
 /* A change against the period before shows only when that period is comparable: five PRs or more, worked in Goal
    rounds. Runs from before Goal rounds existed measure something else, and a handful of PRs is noise. */
 const {totals:t,weeks,prs}=m.data,pv=m.data.previous,prev=pv?.prs>=5&&pv.agentRounds>0?pv:null;
 const key=`${p?.id||''}|${ui.factoryDays}`;if(fxPlay.key!==key){fxPlay.key=key;fxSeen.clear();}
 const panel=(name,cls='')=>{const b=fxB(name);return `<section class="panel fx-rise ${cls} ${b.c}" ${b.a} style="${b.s}">`;};
 const rate=t.prs?t.ready/t.prs:null,prevRate=prev?.prs?prev.ready/prev.prs:null;
 const link=x=>`<a href="${esc(x.url)}" target="_blank" rel="noreferrer">#${x.number}</a>`;
 const readyCard=fxCard({title:'Ready for review',d:0,
  head:`${fxNum(rate==null?null:Math.round(100*rate),{suf:'%'})}${fxDelta(rate==null?null:100*rate,prevRate==null?null:100*prevRate,{points:true})}`,
  caption:`${t.ready} of ${plural(t.prs,'PR')} Warp Speed worked on reached ready for review`,
  chart:`${fxGauge(rate)}<div class="fx-gauge-foot"><span><b>${t.merged}</b> merged</span><span><b>${t.reverted}</b> reverted</span><span><b>${t.prs-t.ready}</b> not ready yet</span></div>`,
  insight:t.merged?(t.reverted?`${t.reverted} of ${t.merged} merged PRs were reverted; read them before trusting the rest.`:`None of the ${plural(t.merged,'merged PR')} has been reverted.`):''});
 const ready=prs.filter(x=>x.hoursToRfr!=null).sort((a,b)=>a.hoursToRfr-b.hoursToRfr);
 const timeCard=fxCard({title:'Time to ready',d:80,
  head:`${t.medianHoursToRfr==null?'–':t.medianHoursToRfr<48?fxNum(t.medianHoursToRfr,{dp:1,suf:'h'}):fxNum(Math.round(t.medianHoursToRfr/24),{suf:'d'})}${fxDelta(t.medianHoursToRfr,prev?.medianHoursToRfr,{invert:true})}`,
  caption:`Median from Warp Speed's first run to ready for review · ${t.medianRoundsToRfr??'–'} repair rounds`,
  chart:fxLolli(weeks.map(w=>({label:new Date(w.week+'T00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}),value:w.medianHoursToRfr})),hours),
  insight:ready.length>1?`Fastest ${link(ready[0])} in ${hours(ready[0].hoursToRfr)}; slowest ${link(ready.at(-1))} in ${hours(ready.at(-1).hoursToRfr)}.`:''});
 const kinds=t.kinds||{},kindRows=Object.keys(FX_KIND).map(k=>({name:FX_KIND[k][0],color:FX_KIND[k][1],value:kinds[k]||0,hint:plural(kinds[k]||0,'round')}));
 const topKind=[...kindRows].sort((a,b)=>b.value-a.value)[0];
 const roundsCard=fxCard({title:'Repair rounds',d:160,
  head:`${fxNum(t.agentRounds)}${fxDelta(t.agentRounds,prev?.agentRounds,{invert:true})}`,
  caption:`What started each round · plus ${plural(t.warpspeedSteps,'rerun or E2E dispatch','reruns and E2E dispatches')} that cost no agent turn`,
  chart:fxShare(kindRows),
  insight:topKind?.value?`${topKind.name} started ${Math.round(100*topKind.value/Math.max(1,t.agentRounds))}% of repair rounds.${topKind.name==='Review'?' Minor CodeRabbit comments no longer start a round on their own.':''}`:''});
 const costly=prs.filter(x=>x.usd).sort((a,b)=>b.usd-a.usd);
 const u=m.data.usage,pu=m.data.previousUsage?.covered&&m.data.previousUsage.runs?m.data.previousUsage:null,topModel=u?.models?.[0];
 // Spend is every agent run that finished in the window, whenever its PR started; the ledger below is per PR.
 const spent=u?u.usd:t.usd,spentBefore=u?pu?.usd:prev?.usd;
 const spendCard=fxCard({title:'Spend',d:240,
  head:`${spent==null?'–':fxNum(spent,{pre:'$',dp:spent<100?2:0})}${fxDelta(spent,spentBefore,{invert:true})}`,
  caption:u?(u.priced?`${plural(u.runs,'agent run')} · ${u.prs?`${usd(u.usd/u.prs)} per PR across ${plural(u.prs,'PR')}`:''}${u.priced<u.runs?` · ${u.runs-u.priced} unpriced`:''}`:'Measuring runs…'):t.pricedPRs?`${usd(t.usdPerPR)} per PR across ${plural(t.pricedPRs,'priced PR')}`:'Measuring runs…',
  chart:costly.length?fxRanked(costly.slice(0,5).map(x=>({label:`${link(x)} <span class="fx-title">${esc(x.title)}</span>`,value:x.usd})),usd):'',
  insight:costly.length&&spent?`${link(costly[0])} alone is ${Math.round(100*costly[0].usd/spent)}% of the spend, over ${plural(costly[0].agentRounds,'repair round')}.`:''});
 const big=v=>v>=1e9?fxNum(v/1e9,{dp:1,suf:'B'}):fxNum(v/1e6,{dp:1,suf:'M'});
 const usageCards=u?[fxCard({title:'Tokens',d:0,
   head:`${big(u.tokens)}${fxDelta(u.tokens,pu?.tokens,{invert:true})}`,
   caption:'Input and output across every measured agent run',
   chart:`<div class="fx-io"><div><small>Input</small><strong>${esc(fxTok(u.input))}</strong><span>${u.input?`${Math.round(100*u.cached/u.input)}% cached`:''}</span></div><div><small>Output</small><strong>${esc(fxTok(u.output))}</strong><span>${u.tokens?`${(100*u.output/u.tokens).toFixed(1)}% of tokens`:''}</span></div></div>`}),
  fxCard({title:'Unit cost',d:120,
   head:`${u.perMillion==null?'–':fxNum(u.perMillion,{pre:'$',dp:2})}<span class="fx-unit">per 1M tokens</span>${fxDelta(u.perMillion,pu?.perMillion,{invert:true})}`,
   caption:u.usd!=null&&u.runs?`${usd(u.usd/u.runs)} per agent run · cached input is billed lower`:'Tokens priced in Settings'}),
  fxCard({title:'Top model',d:180,
   head:topModel?`<span class="fx-model" title="${esc(topModel.model)}">${esc(topModel.model)}</span>`:'–',
   caption:topModel?`${Math.round(100*topModel.runs/Math.max(1,u.runs))}% of runs${u.usd?` · ${Math.round(100*topModel.usd/u.usd)}% of spend`:''}`:'',
   chart:u.models.length>1?`<div class="fx-models">${fxRanked(u.models.slice(0,4).map(x=>({label:esc(x.model),value:x.runs})),v=>plural(v,'run'))}</div>`:''})].join(''):'';
 // Spend per week as plain bars, oldest first; days are summed into the weeks they fall in.
 const usageWeeks=u?(u.step==='week'?u.series:u.series.reduce((w,x,i)=>{if(i%7===0)w.push({at:x.at,usd:0,input:0,output:0});const c=w.at(-1);c.usd+=x.usd;c.input+=x.input;c.output+=x.output;return w;},[])):[];
 const weekMax=Math.max(1e-9,...usageWeeks.map(w=>w.usd)),weekDay=at=>new Date(at).toLocaleDateString(undefined,{month:'short',day:'numeric'});
 const usageTrend=u?fxCard({title:'Usage trends',cls:'is-wide',d:360,
   caption:'Spend and tokens per week',
   chart:usageWeeks.some(w=>w.usd||w.input)?`<ol class="fx-bars fx-weeks">${usageWeeks.map((w,i)=>`<li class="fx-rise" style="${fxD(i*70)};--c:var(--topaz)" title="${esc(`Week of ${weekDay(w.at)}: ${usd(w.usd)}, ${fxTok(w.input)} in, ${fxTok(w.output)} out`)}"><span class="fx-bars-label">${esc(weekDay(w.at))}</span><span class="fx-bars-track"><i class="fx-grow-x" style="${fxD(150+i*70)};width:${(100*w.usd/weekMax).toFixed(1)}%"></i></span><strong>${esc(usd(w.usd))}</strong><small>${esc(fxTok(w.input+w.output))} tokens</small></li>`).join('')}</ol>`:'<p class="hint">No measured runs in this window.</p>'}):'';
 // The model trial: Goals that start on a conflict or failing CI, split between the usual model and the trial one.
 const arms=m.data.trial?.arms||[];
 const trialCard=arms.length?fxCard({title:'Model trial',cls:'is-wide',d:380,
   caption:'Goals that start on a merge conflict or failing CI, half on each model',
   chart:`<div class="fx-io fx-arms">${arms.map(a=>`<div><small>${esc(a.arm==='trial'?'Trial':'Usual')}</small><strong class="fx-model">${esc(a.model)}</strong><span>${a.runs?`${Math.round(100*a.rfr/a.runs)}% reached ready for review · ${plural(a.runs,'run')}${a.priced?` · ${usd(a.usd/a.priced)} a run`:''}`:''}</span></div>`).join('')}</div>`}):'';
 const perPR=x=>x?.prs?x.agentRounds/x.prs:null;
 const weeksCard=fxCard({title:'Where rounds went',cls:'is-wide',d:320,
  head:`${fxNum(perPR(t),{dp:1})}<span class="fx-unit">repair rounds per PR</span>${fxDelta(perPR(t),perPR(prev),{invert:true})}`,
  caption:'Repair rounds per week by what started them · a PR counts in the week Warp Speed first worked on it',
  chart:weeks.length?fxStack(weeks):'<p class="hint">No PRs in this window.</p>',
  insight:weeks.length>1?(()=>{const a=weeks.at(-2),b=weeks.at(-1),per=w=>w.prs?w.rounds/w.prs:0;return `${per(b)<per(a)?'Fewer':'More'} rounds per PR this week than last: ${per(b).toFixed(1)} against ${per(a).toFixed(1)}.`;})():''});
 const qStat=(label,v,{suf='',dp=0,was,invert=false,points=false,hint=''})=>`<div class="fx-stat" title="${esc(hint)}"><small>${label}</small><strong>${fxNum(v,{suf,dp})}</strong>${fxDelta(v,was,{invert,points})}</div>`;
 const qualityCard=fxCard({title:'Quality',cls:'is-wide',d:400,
  caption:'What each ready PR cost to get there, and how often the work came back',
  chart:`<div class="fx-imp-stats fx-quality">${[
   qStat('Runs per ready PR',t.runsPerRfr,{dp:1,was:prev?.runsPerRfr,invert:true,hint:'Every run on these PRs, divided by the PRs that reached ready for review'}),
   qStat('Pushes to ready',t.pushesPerRfr,{dp:1,was:prev?.pushesPerRfr,invert:true,hint:'Heads CI ran on before the one that was ready, plus that one'}),
   qStat('First push green',t.firstPushGreen,{suf:'%',was:prev?.firstPushGreen,points:true,hint:'PRs whose CI never sent work back to the agent before ready'}),
   qStat('Changes requested',t.changesRequested,{suf:'%',was:prev?.changesRequested,invert:true,points:true,hint:'PRs a reviewer asked to change'}),
   qStat('Closed unmerged',t.closedUnmerged,{suf:'%',was:prev?.closedUnmerged,invert:true,points:true,hint:'Finished PRs that closed without merging'}),
  ].join('')}</div>`,
  insight:t.firstPushGreen!=null&&t.firstPushGreen<50?`CI sent ${Math.round(100-t.firstPushGreen)}% of PRs back to the agent. Each check moved into the preflight is a round it no longer costs.`:''});
 const lanes=m.data.lanes||[];
 // Each lane's open PRs by state, against the project's open-PR limit.
 const prState=openPRStates(),laneStates=l=>{const c=Object.fromEntries(OPEN_STATES_SHOWN.map(([k])=>[k,0]));for(const [id,s] of prState){const pr=state.prs.find(x=>x.id===id);if(projectOf(pr)?.id===l.id)c[s]++;}return c;};
 const laneRows=lanes.map(l=>({...l,states:laneStates(l)})).map(l=>({...l,shown:Object.values(l.states).reduce((a,b)=>a+b,0)}));
 const laneTotal=k=>laneRows.reduce((s,l)=>s+l.states[k],0);
 const laneRow=(l,i)=>{const scale=Math.max(1,l.cap,l.shown),parts=OPEN_STATES_SHOWN.filter(([k])=>l.states[k]);
  return `<li class="fx-lane fx-rise is-${l.lane}" style="${fxD(i*40)}" title="${esc([...parts.map(([k,label])=>`${l.states[k]} ${label.toLowerCase()}`),l.next?.error||l.next?.wait||''].filter(Boolean).join(' · '))}"><span>${esc(l.name)}</span><span class="fx-lane-bar">${parts.map(([k,,c])=>`<i class="fx-grow-x" style="width:${(100*l.states[k]/scale).toFixed(1)}%;background:${c}"></i>`).join('')}</span><b>${l.shown}/${l.cap}</b><small>${l.auto?l.lane==='own'?'auto':'quick wins':'auto off'}</small></li>`;};
 const lanesCard=lanes.length?fxCard({title:'Lanes',cls:'is-wide',d:480,
  head:`${fxNum(laneTotal('ready'))}<span class="fx-unit">ready for review of ${laneRows.reduce((s,l)=>s+l.shown,0)} open</span>`,
  caption:`<span class="fx-legend">${OPEN_STATES_SHOWN.map(([k,label,c])=>`<span><i style="background:${c}"></i>${esc(label)} ${laneTotal(k)}</span>`).join('')}</span>`,
  chart:`<ul class="fx-lanes">${[...laneRows].sort((a,b)=>b.shown-a.shown||b.states.ready-a.states.ready||a.name.localeCompare(b.name)).map(laneRow).join('')}</ul>`,
  insight:!lanes.some(l=>l.auto)?'Turn on lane.own.auto or lane.upstream.auto in the settings file to launch on their own.':''}):'';
 const maxH=Math.max(...prs.map(x=>x.hoursToRfr||0)),maxR=Math.max(...prs.map(x=>x.agentRounds||0)),maxU=Math.max(...prs.map(x=>x.usd||0));
 const STATE={MERGED:['Merged','green'],CLOSED:['Closed','muted']};
 const prRows=prs.map((x,i)=>{const [label,tone]=STATE[x.state]||(x.rfrAt?['Ready','purple']:['Open','amber']);
  return `<tr class="fx-rise" style="${fxD(Math.min(i,14)*35)}"><th scope="row">${link(x)} <span class="fx-title">${esc(x.title)}</span></th><td>${badge(x.reverted?'Reverted':label,x.reverted?'red':tone)}</td>${fxHeat(x.hoursToRfr,maxH,'var(--sapphire)',hours(x.hoursToRfr))}${fxHeat(x.agentRounds,maxR,'var(--amethyst)',`${x.agentRounds}${x.warpspeedSteps?` <small>+${x.warpspeedSteps}</small>`:''}`)}<td>${fxKindBar(x.kinds)}</td><td>${x.touches}</td>${money?fxHeat(x.usd,maxU,'var(--topaz)',x.usd!=null?usd(x.usd):'–'):''}</tr>`;}).join('');
 const sc=factoryData(`/api/factory/scores?${q}&days=${ui.factoryDays}`)?.data;
 const VERDICT={worth:'green',waste:'red',unclear:'muted'},RULE_COLORS=['var(--amethyst)','var(--topaz)','var(--sapphire)','var(--ruby)','var(--emerald)','#ec4899','#14b8a6'];
 const ruleColor=Object.fromEntries((sc?.byRule||[]).map((r,i)=>[r.rule,RULE_COLORS[i%RULE_COLORS.length]])),ruleLabel=Object.fromEntries((sc?.byRule||[]).map(r=>[r.rule,r.label]));
 const prLink=n=>p?`<a href="https://github.com/${esc(p.repo)}/pull/${n}" target="_blank" rel="noreferrer">#${n}</a>`:`#${n}`;
 const shown=sc?.runs.slice(0,ui.factoryScored||12)||[],maxPts=Math.max(1,...shown.map(r=>r.points));
 const meter=r=>{const tone=r.points>=8?'is-high':r.points>=4?'is-mid':'is-low';
  return `<div class="fx-waste ${tone}"><strong>${r.points}</strong><small>waste</small><span class="fx-waste-bar" style="width:${(100*r.points/maxPts).toFixed(1)}%">${r.findings.map((x,k)=>`<i class="fx-grow-x" style="${fxD(120+k*90)};flex:${x.points} 1 0;--c:${ruleColor[x.rule]||'var(--muted)'}" title="${esc(`${ruleLabel[x.rule]||x.rule}: ${x.points}`)}"></i>`).join('')}</span></div>`;};
 const scorers=sc?`${panel('scorers')}<header class="panel-head"><h3>Scorers</h3><small>${sc.clean} of ${sc.scored} Goal runs clean · Model judge ${sc.judge?.enabled?`on, ${Math.round(100*sc.judge.sample)}% of Self-improve runs, at most ${sc.judge.maxRuns} a week`:'off'}</small></header>
  <div class="fx-pad">${fxBars(sc.byRule.map((r,i)=>({name:r.label,value:r.findings,color:RULE_COLORS[i%RULE_COLORS.length],hint:plural(r.runs,'run')})))}</div>
  ${fxInsight((()=>{const top=[...sc.byRule].sort((a,b)=>b.findings-a.findings)[0];return top?.findings?`${esc(top.label)} is the most common waste: ${plural(top.findings,'finding')} across ${plural(top.runs,'run')}. ${sc.clean} of ${sc.scored} Goal runs were clean.`:'';})())}
  ${sc.runs.length?`<ol class="fx-scored">${shown.map((r,i)=>`<li class="fx-rise" style="${fxD(Math.min(i,10)*50)}">${meter(r)}<div class="fx-scored-body"><header><strong>${r.prs.map(prLink).join(', ')}</strong><span class="fx-chip">${esc(r.end)}</span><span class="fx-chip">${plural(r.rounds,'round')}</span><small>${esc(dayLabel(r.startedAt))}${money&&r.usd!=null?` · ${usd(r.usd)}`:''}</small></header><ul>${r.findings.filter(x=>money||x.rule!=='cost-heavy').map(x=>`<li style="--c:${ruleColor[x.rule]||'var(--muted)'}" title="${esc(x.why)}"><b>${esc(ruleLabel[x.rule]||x.rule)}</b><span>${esc(x.why)}</span></li>`).join('')}${(r.judge?.rounds||[]).map(j=>`<li class="fx-judge">${gemDot(VERDICT[j.verdict])}<b>Judge, round ${j.round}: ${esc(j.verdict)}</b><span>${esc(j.why)}</span></li>`).join('')}</ul></div></li>`).join('')}</ol>${sc.runs.length>(ui.factoryScored||12)?`<button class="load-more" data-do="moreScored">Show more · ${ui.factoryScored||12} of ${sc.runs.length}</button>`:''}`:'<p class="hint pad">No scorer found waste in this window.</p>'}
 </section>`:'';
 const cp=factoryData(`/api/factory/compute?${q}${ui.remoteCheck?'&check=1':''}`)?.data,ck=cp?.check;
 const PRIO={normal:'normal priority',low:'low priority, so the machine stays usable',background:'background priority, slowest and lightest'};
 const compute=cp?`${panel('compute')}<header class="panel-head"><h3>Compute</h3><small>${cp.busy} of ${cp.maxAgents} agents running here</small></header><div class="fx-compute">
  <p>Agents run here at ${esc(PRIO[cp.priority]||cp.priority)}; at most ${plural(cp.maxAgents,'agent')} run at once, and the rest wait for a slot.</p>
  ${cp.remote?`<p>Remote machine <code>${esc(cp.remote.host)}</code> at <code>${esc(cp.remote.root)}</code>: ${cp.remote.enabled?`on for Codex runs on one PR${cp.remote.running?`, ${plural(cp.remote.running,'run')} there now`:''}`:'set but off'}. ${ck?ck.reachable?`Reachable; git ${ck.git?'found':'missing'}, Codex ${ck.agent?'found':'missing'}.`:`Not reachable: ${esc(ck.error)}`:`<button class="link-button" data-do="remoteCheck">Check it</button>`}</p>`:'<p>No remote machine. Set <code>compute.remote</code> in the settings file to run agent turns on one over SSH.</p>'}
 </div></section>`:'';
 const mem=p?factoryData(`/api/memory/${encodeURIComponent(p.id)}`)?.data:null,memory=mem?fxMemory(mem,p,panel):'';
 const bm=p?factoryData(`/api/factory/benchmark?${q}`)?.data:null,lastBench=bm?.benchmarks?.[0];
 const benchChart=b=>{const pts=b.summary.filter(x=>x.score!=null);if(!pts.length||!money)return '';
  const maxUSD=Math.max(0.01,...pts.map(x=>x.usdPerCase||0)),W=320,H=160,X=v=>24+(W-40)*(v/maxUSD),Y=v=>H-20-(H-36)*v;
  return `<svg class="fx-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Score against cost per case"><line x1="24" y1="${H-20}" x2="${W-8}" y2="${H-20}"/><line x1="24" y1="8" x2="24" y2="${H-20}"/><text x="${W-8}" y="${H-6}" text-anchor="end">${esc(usd(maxUSD))} per case</text><text x="28" y="16">score 1</text>${pts.map(x=>`<circle cx="${X(x.usdPerCase||0)}" cy="${Y(x.score)}" r="5"/><text x="${X(x.usdPerCase||0)+8}" y="${Y(x.score)+4}">${esc(x.config)}</text>`).join('')}</svg>`;};
 const bench=bm?`${panel('bench')}<header class="panel-head"><h3>Benchmark</h3><small>${plural(bm.available,'past round')} with a known fix · configurations ${esc(bm.configs.map(c=>c.name).join(', ')||'none')}</small></header><div class="fx-compute">
  <p>Replays recent rounds whose fix is known with each configuration in Settings, in a scratch checkout that never pushes, and scores how much of the real fix each one reproduced against what it cost. Each replay is a real agent turn and costs about what a round does.</p>
  <p>${lastBench?.status==='running'?`<button class="button ghost" data-do="benchStop">Stop the benchmark</button>`:`<button class="button ghost" data-do="benchStart" data-cases="3"${bm.available?'':' disabled'}>Replay 3 rounds × ${plural(bm.configs.length,'configuration')}</button>${Object.entries(bm.kinds||{}).map(([k,n])=>` <button class="button ghost" data-do="benchStart" data-cases="3" data-kind="${esc(k)}" title="${esc(plural(n,`past ${k} round`))}">Only ${esc(k)} rounds</button>`).join('')}`}</p>
  ${lastBench?`<h4>${esc(dayLabel(lastBench.startedAt))} · ${esc(lastBench.status)}${lastBench.error?` · ${esc(lastBench.error)}`:''}</h4>${benchChart(lastBench)}
   <table class="fx-table"><thead><tr><th>Configuration</th><th>Replays</th><th>Score</th>${money?'<th>Per case</th>':''}<th>Minutes</th></tr></thead><tbody>${lastBench.summary.map(x=>`<tr><th scope="row">${esc(x.config)} <small class="fx-title">${esc([x.model,x.effort].filter(Boolean).join(' '))}</small></th><td>${x.done}${x.failed?` · ${x.failed} failed`:''} of ${x.n}</td><td>${x.score??'–'}</td>${money?`<td>${x.usdPerCase!=null?usd(x.usdPerCase):'–'}</td>`:''}<td>${x.minsPerCase??'–'}</td></tr>`).join('')}</tbody></table>
   <ul class="fx-list">${lastBench.cases.filter(c=>c.replayed||c.error||!lastBench.want).map(c=>`<li>#${c.pr} round ${c.round} <small>${esc(c.kind)} · ${esc(c.signature.slice(0,100))}${c.error?` · ${esc(c.error)}`:''}</small>${lastBench.results.filter(r=>r.case===c.id).map(r=>` <small>${esc(r.config)}: ${r.error?esc('failed, '+r.error.slice(0,80)):r.score!=null?`${r.score} (files ${r.files}, lines ${r.lines})${money&&r.usd!=null?' · '+usd(r.usd):''}`:'running'}</small>`).join('')}</li>`).join('')}</ul>`:''}
 </div></section>`:'';
 const cfg=f?.data;
 const file=cfg?`${panel('file','fx-file')}<header class="panel-head"><h3>Settings</h3><small>The rules every run follows · edit ${esc((cfg.sources||[]).join(' + ')||'factory/default.json')} to change them</small></header>${(cfg.errors||[]).length?`<ul class="fx-errors">${cfg.errors.map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`:''}${fxSettings(cfg.config||{},cfg.scorerNames||{})}</section>`:'';
 return `${head}${accounts}${days}<div class="fx-page">${usageCards?`<div class="fx-grid is-three">${usageCards}</div>`:''}<div class="fx-grid${money?'':' is-three'}">${readyCard}${timeCard}${roundsCard}${money?spendCard:''}${weeksCard}${usageTrend}${trialCard}${qualityCard}${lanesCard}</div>
 ${scorers}${memory}${bench}${panel('ledger')}<header class="panel-head"><h3>PR ledger</h3><small>Deeper colour means more ${money?'time, rounds or spend':'time or rounds'} · +n are reruns and E2E dispatches</small></header>${prs.length?`<div class="fx-scroll"><table class="fx-table"><thead><tr><th>PR</th><th>State</th><th>To ready</th><th>Repair rounds</th><th>Started by</th><th>Runs</th>${money?'<th>Spend</th>':''}</tr></thead><tbody>${prRows}</tbody></table></div>`:'<p class="hint pad">No PRs in this window.</p>'}</section>${compute}${file}</div></section>`;
}
function entryHead(id,ic,title,sub,status,tone,label=runStatus(status)[0],stop=''){
 const expanded=expandedRuns.has(id)||status==='running',inner=`<span class="timeline-icon tone-${tone}">${icon(ic)}</span><span class="timeline-title"><strong>${esc(title)}</strong><small>${sub}</small></span>${badge(label,tone)}`;
 if(status==='running')return `<div class="timeline-head">${inner}${stop}</div>`;
 return `<button class="timeline-head" data-do="toggleRun" data-id="${esc(id)}" aria-expanded="${expanded}">${inner}${icon(expanded?'down':'right','row-chevron')}</button>`;
}
function runEntry(run){
 const [label,tone]=runState(run),expanded=expandedRuns.has(run.id)||run.status==='running';
 const sub=`${new Date(run.startedAt).toLocaleTimeString(undefined,{timeStyle:'short'})} · ${run.status==='running'?`running ${duration(run.startedAt)}`:duration(run.startedAt,run.finishedAt)} · ${esc(runSummary(run)).slice(0,180)}`;
 return `<article class="timeline-item tone-${tone}">${entryHead(run.id,ACTIONS[runAction(run)]?.icon||'sparkles',runTitle(run),sub,run.status,tone,label,`<button class="button ghost small" data-do="stopRun" data-id="${esc(run.id)}">${icon('stop')}Stop</button>`)}${expanded?`<div class="timeline-body">${runBody(run)}${run.issueShortlist?`<p class="issue-result-summary">${esc(run.issueShortlist.summary)}</p>`:''}</div>`:''}</article>`;
}
function batchEntry(b){
 const [,tone]=runStatus(b.status),expanded=expandedRuns.has(b.id)||b.status==='running';
 const done=b.projects.filter(x=>['completed','blocked','failed','stopped','interrupted'].includes(x.status)).length;
 const sub=`${new Date(b.startedAt).toLocaleTimeString(undefined,{timeStyle:'short'})} · ${plural(b.projects.length,'project')} · ${done} done${b.publish?' · push allowed':' · local only'}`;
 return `<article class="timeline-item tone-${tone}">${entryHead(b.id,ACTIONS[b.command]?.icon||'layers',`${ACTIONS[b.command]?.label||b.command} · ${b.projects.length>2?plural(b.projects.length,'project'):b.projects.map(x=>x.name).join(', ')}`,sub,b.status,tone,undefined,`<button class="button ghost small" data-do="stopBatch" data-id="${esc(b.id)}" title="Stops every project in this run">${icon('stop')}Stop</button>`)}
 ${expanded?`<div class="timeline-body"><ul class="batch-results">${b.projects.map(x=>{const run=x.runId&&state.runs.find(r=>r.id===x.runId),key=b.id+x.projectId,open=expandedBatchRows.has(key),[l,t]=runStatus(x.status);return `<li><div class="batch-result-head">${gemDot(t,x.status==='running'?'pulse':'')}<strong>${esc(x.name)}</strong>${badge(l,t)}<span class="batch-reason">${esc(x.reason||(x.status==='queued'?'Waiting to start':x.status==='running'?run?.phase||'Preparing…':''))}</span>${run?`<button class="link-button" data-do="toggleBatchRow" data-id="${esc(key)}" aria-expanded="${open}">${open?'Hide report':'Report'}</button>`:''}${['running','queued'].includes(x.status)&&b.status==='running'?`<button class="link-button" data-do="stopBatch" data-id="${esc(b.id)}" data-project="${esc(x.projectId)}">Stop</button>`:''}</div>${open&&run?`<div class="batch-result-body">${runBody(run)}</div>`:''}</li>`;}).join('')}</ul></div>`:''}</article>`;
}

/* ───────────────────────── Skills ───────────────────────── */

function skillGroupOf(doc){
 const id=doc.id;
 if(/^\.warpspeed\//.test(id))return 'runs';
 if(id.startsWith('projects/'))return 'project:'+(doc.projectId||id.split('/')[1]);
 if(id.startsWith('references/'))return 'references';
 if(id.startsWith('playbooks/'))return 'playbooks';
 if(id.startsWith('integrations/')||id.startsWith('automations/'))return 'integrations';
 return 'core';
}
function skillGroupName(key){
 if(key==='runs')return 'Run notes';if(key==='references')return 'References';if(key==='playbooks')return 'Playbooks';if(key==='integrations')return 'Integrations & automations';if(key==='core')return 'Warp Speed core';
 const id=key.slice(8),p=state.projects.find(x=>x.id===id);return p?.name||id.split('-').map(w=>w[0]?.toUpperCase()+w.slice(1)).join(' ');
}
async function loadSkills(){
 try{
  if(!ui.skillDocs){ui.skillDocs=await api('/api/skills');render();}
  if(ui.skillDocId&&ui.skillDoc?.id!==ui.skillDocId){ui.skillDoc=null;ui.skillError='';render();const d=await api('/api/skills/read?id='+encodeURIComponent(ui.skillDocId));if(ui.page==='skills'&&ui.skillDocId===d.id){ui.skillDoc=d;render();}}
 }catch(e){ui.skillError=e.message;render();}
}
function skillsPage(){
 if(ui.skillDocId)return skillDocPage();
 if(!ui.skillDocs)return `${pageHeader('Skills','The guidance your agent follows, shared and per project.')}${ui.skillError?`<p class="error-text">${esc(ui.skillError)}</p><button class="button ghost" data-do="nav" data-page="skills">Retry</button>`:loadingBlock('Loading the skill library…')}`;
 const groups=new Map();
 for(const d of ui.skillDocs){const g=skillGroupOf(d);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(d);}
 const order=['core','references','playbooks','integrations',...[...groups.keys()].filter(k=>k.startsWith('project:')).sort((a,b)=>skillGroupName(a).localeCompare(skillGroupName(b))),'runs'].filter(k=>groups.has(k));
 const p=project();
 if(!ui.skillGroup||!groups.has(ui.skillGroup))ui.skillGroup=p&&groups.has('project:'+p.id)?'project:'+p.id:'core';
 const q=ui.skillQuery.toLowerCase();
 const docs=(q?ui.skillDocs.filter(d=>skillGroupOf(d)!=='runs'||ui.skillGroup==='runs'):groups.get(ui.skillGroup)).filter(d=>!q||`${d.title} ${d.id}`.toLowerCase().includes(q)).sort((a,b)=>Number(b.kind==='Skill')-Number(a.kind==='Skill')||a.title.localeCompare(b.title));
 const nav=key=>`<button class="side-item ${ui.skillGroup===key&&!q?'active':''}" data-do="skillGroup" data-value="${esc(key)}">${key.startsWith('project:')?icon('folder'):key==='runs'?icon('clock'):key==='core'?icon('gem'):icon('book')}<span>${esc(skillGroupName(key))}</span><span class="count">${groups.get(key).length}</span></button>`;
 return `${pageHeader('Skills','The guidance your agent follows, shared and per project.')}
 <div class="skills-layout">
  <aside class="side-nav"><div class="side-label">Shared</div>${order.filter(k=>!k.startsWith('project:')&&k!=='runs').map(nav).join('')}<div class="side-label">Projects</div>${order.filter(k=>k.startsWith('project:')).map(nav).join('')}${groups.has('runs')?`<div class="side-label">History</div>${nav('runs')}`:''}</aside>
  <section class="skills-main">
   <label class="search wide">${icon('search')}<input id="skill-search" data-input="skillQuery" placeholder="Search every skill…" value="${esc(ui.skillQuery)}" aria-label="Search skills"><kbd>/</kbd></label>
   <h2 class="section-title">${q?`Results for “${esc(ui.skillQuery)}”`:esc(skillGroupName(ui.skillGroup))}<span class="count">${docs.length}</span></h2>
   ${ui.skillGroup==='runs'&&!q?'<p class="hint">Notes and receipts written by past runs. Useful for audits; not part of the guidance.</p>':''}
   <div class="doc-list">${docs.slice(0,ui.skillLimit).map(d=>`<button class="doc-item" data-do="skillDoc" data-id="${esc(d.id)}">${icon(d.kind==='Skill'?'gem':'file')}<span><strong>${esc(d.title)}</strong><small>${esc(d.id)}</small></span>${d.kind==='Skill'?'<span class="tag tone-amethyst">Skill</span>':''}${icon('right','row-chevron')}</button>`).join('')||emptyState('search','No skills found','Try a different search.')}</div>
   ${docs.length>ui.skillLimit?`<button class="load-more" data-do="moreSkills">Show more · ${ui.skillLimit} of ${docs.length}</button>`:''}
  </section>
 </div>`;
}
function skillDocPage(){
 const d=ui.skillDoc;
 return `<button class="back-link" data-do="skillBack">${icon('back')}All skills</button>
 ${d?`${pageHeader(d.title,`<code>${esc(d.id)}</code>`,`<button class="button ghost small" data-do="copy" data-text="${esc(d.content)}">${icon('copy')}Copy</button>`)}<article class="panel markdown">${markdown(d.content)}</article>`:ui.skillError?`<p class="error-text" role="alert">${esc(ui.skillError)}</p>`:loadingBlock('Opening document…')}`;
}
function inline(text){
 return esc(text).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g,'$1<em>$2</em>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}
function markdown(src){
 const lines=String(src).replace(/\r/g,'').split('\n'),out=[];let i=0;
 while(i<lines.length){
  const line=lines[i];
  if(/^```/.test(line)){const buf=[];i++;while(i<lines.length&&!/^```/.test(lines[i]))buf.push(lines[i++]);i++;out.push(`<pre class="log">${esc(buf.join('\n'))}</pre>`);continue;}
  const h=/^(#{1,4})\s+(.*)$/.exec(line);if(h){out.push(`<h${h[1].length+1}>${inline(h[2])}</h${h[1].length+1}>`);i++;continue;}
  if(/^\s*\|/.test(line)){const rows=[];while(i<lines.length&&/^\s*\|/.test(lines[i]))rows.push(lines[i++]);const cells=r=>r.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim());const body=rows.filter(r=>!/^\s*\|[\s:|-]+\|\s*$/.test(r));out.push(`<div class="table-scroll"><table class="data-table"><thead><tr>${cells(body[0]).map(c=>`<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.slice(1).map(r=>`<tr>${cells(r).map(c=>`<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);continue;}
  if(/^\s*([-*]|\d+\.)\s+/.test(line)){const ordered=/^\s*\d+\./.test(line),items=[];
   for(;i<lines.length;i++){if(/^\s*([-*]|\d+\.)\s+/.test(lines[i]))items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/,''));else if(/^\s{2,}\S/.test(lines[i]))items[items.length-1]+=' '+lines[i].trim();else break;}out.push(`<${ordered?'ol':'ul'}>${items.map(t=>`<li>${inline(t)}</li>`).join('')}</${ordered?'ol':'ul'}>`);continue;}
  if(/^>\s?/.test(line)){const buf=[];while(i<lines.length&&/^>\s?/.test(lines[i]))buf.push(lines[i++].replace(/^>\s?/,''));out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`);continue;}
  if(!line.trim()){i++;continue;}
  const buf=[];while(i<lines.length&&lines[i].trim()&&!/^(#{1,4}\s|```|\s*\||\s*([-*]|\d+\.)\s|>)/.test(lines[i]))buf.push(lines[i++]);
  out.push(`<p>${inline(buf.join(' '))}</p>`);
 }
 return out.join('');
}

/* ───────────────────────── Guide ───────────────────────── */

/* Stations: 0 Issue, 1 Repair, 2 Commit, 3 Push, 4 CI, 5 Images, 6 PR Advisor, 7 Ready, 8 CodeRabbit, 9 E2E, 10 Approval, 11 Land. */
const journeyScenes={
 autopilot:[[0,'researching','Start from an issue.','Read the issue, the code and the project guidance.',0,0,0],[1,'changing','Make the change locally.','One focused patch, nothing beyond the issue.',0,1,0],[1,'testing locally','Run the project’s checks locally.','Only green work gets pushed.',0,1,0],[3,'draft','Open the PR as a draft.','Draft-first projects let CI settle before asking for review.',0,1,0],[4,'CI passed','GitHub CI runs on the draft.','Hosted checks cover what a local run cannot.',0,1,0],[6,'ready for review','Mark it ready. Review finds two issues.','Maintainers review the exact head that passed CI.',2,1,0],[1,'repairing','Back to Repair.','Both findings become one tested patch.',2,2,0],[1,'testing locally','Green again locally.','The repair is checked before it is pushed.',0,2,0],[3,'pushed','Push the repair.','The PR head moves to the repaired commit.',0,2,0],[4,'CI passed','CI is green on the new head.','Every pushed revision is checked again.',0,2,0],[9,'E2E passed','Dispatched E2E passes on the new head.','Live runtime tests run against the exact head under review.',0,2,0],[10,'approved','Approved. Into the merge queue.','Required approvals and branch rules still apply.',0,2,0],[11,'merged','A small change. A real milestone.','Preview: the PR lands on main.',0,2,1]],
 goal:[[0,'researching','Start from an issue.','Read the issue and the code.',0,0,0],[1,'changing','Make the change.','The work stays local until it is checked.',0,1,0],[1,'testing locally','Checks pass locally.','Ready-first projects open the PR only now.',0,1,0],[3,'ready for review','Open the PR ready for review.','No draft: maintainers can review it straight away.',0,1,0],[4,'CI passed','GitHub CI passes.','The pushed head matches what passed locally.',0,1,0],[6,'reviewing','Review finds two issues.','Findings go back to Repair.',2,1,0],[1,'repairing','Repair the change.','Then the local checks and a new push.',2,2,0],[4,'CI passed','Pushed. CI passes again.','A new revision means a fresh run of checks.',0,2,0],[6,'re-review','Another pass. One issue left.','Every revision gets a fresh review.',1,2,0],[1,'repairing','Repair again.','The loop repeats until the review is clear.',1,3,0],[4,'CI passed','Pushed. CI passes.','Still green on the latest head.',0,3,0],[6,'all clear','All clear on the latest revision.','No actionable findings remain.',0,3,0],[10,'approved','Approved on the latest revision.','Branch rules are checked before landing.',0,3,0],[11,'merged','Landed. On to the next issue.','Preview: the PR lands on main.',0,3,1]],
 chain:[[0,'5 linked issues','Five changes. One connected journey.','Each change builds on the one beneath it.',0,0,0],[1,'changing','Make all five layers locally.','Keep the contracts between layers intact.',0,1,0],[1,'testing locally','Check every layer locally.','Each layer passes with the ones beneath it.',0,1,0],[3,'5 drafts','Open five draft PRs, in order.','Each PR depends on the one beneath it.',0,1,0],[4,'layer 3 failed','Layer three fails CI.','Dependent layers wait. Nothing skips a failed check.',0,1,2],[1,'repairing layer 3','Back to Repair for layer three.','Update the dependent layers after the repair.',0,2,2],[4,'all checks passed','Green across all five layers.','Every dependent revision passes its checks.',0,2,5],[6,'reviewing','Review every layer.','Check the changes and the contracts between them.',0,2,0],[10,'approved','Approved, layer by layer.','Parents land first, then the changes built on top.',0,2,0],[11,'landing 1 / 5','The foundation lands.','Four dependent changes follow.',0,2,1],[11,'landing 3 / 5','The chain comes together.','Three landed. Two to go.',0,2,3],[11,'merged','All five landed on main.','Preview complete. One celebration for the whole chain.',0,2,5]]
};
function guidePage(){
 const card=(key,pushes)=>`<article class="guide-card"><span class="guide-icon">${icon(ACTIONS[key].icon)}</span><div><h3>${ACTIONS[key].label}</h3><p>${esc(ACTIONS[key].desc)}</p><small>${pushes}</small></div></article>`;
 const commands=[['Warp Speed status gateway-api','Read live PR, CI and review state'],['Warp Speed repair airflow','Repair your open PRs in one project'],['Warp Speed repair all','Repair across every eligible project'],['Warp Speed goal https://github.com/owner/repo/pull/123','Review ↔ repair one PR until clear'],['Warp Speed auto pilot airflow','Own delivery for a project’s PRs'],['Warp Speed chain <parent PR> <child PR>','Dependent PRs, in order'],['Warp Speed launch airflow next','Repair first, then one new contribution'],['Warp Speed learn airflow','Improve project guidance'],['Warp Speed train airflow','Repair → Learn → Launch, once'],['Warp Speed bootstrap gateway-api https://github.com/kubernetes-sigs/gateway-api','Add a project']];
 return `${pageHeader('Guide','How Warp Speed moves your work from pull request to main.')}
 ${journeyLive()}
 <section class="guide-flow">
  <div class="flow-step"><span class="flow-num">1</span>${icon('grid')}<h3>Pick a project</h3><p><strong>Projects</strong> shows every repository you contribute to, how full its PR queue is, and what needs you.</p></div>
  <div class="flow-step"><span class="flow-num">2</span>${icon('workspace')}<h3>Do the work</h3><p>In <strong>Workspace</strong>, tick the PRs you care about and choose an action, or find a new issue to launch.</p></div>
  <div class="flow-step"><span class="flow-num">3</span>${icon('activity')}<h3>Follow the run</h3><p><strong>Activity</strong> keeps every run, its live stages, the agent’s report and anything that blocked it.</p></div>
 </section>
 <div class="callout sapphire">${icon('shield')}<div><strong>You stay in control.</strong> <span>Nothing is pushed unless you switch on push for that run. Landing needs a separate, explicit switch and still obeys branch rules and required reviews. One agent runs at a time, runs stop after 60 minutes, and you can stop any run.</span></div></div>
 <h2 class="section-title">Fix existing pull requests</h2>
 <div class="guide-grid">${card('status','Read-only')}${card('explain','Read-only')}${card('repair','Pushes only if you allow')}${card('autopilot','One PR · may land only with explicit permission')}${card('chain','Two or more PRs · may land only with explicit permission')}${card('learn','Updates Warp Speed’s project guidance only')}</div>
 <h2 class="section-title">Review pull requests</h2>
 <p class="hint">When someone asks you to review, the PR shows up in the project's Review tab with a notification. Pick how much Warp Speed does for each project.</p>
 ${reviewDemoJourney()}
 <p class="hint rj-off">${icon('inbox')}<strong>Off</strong> only notifies you and lists the request. Nothing starts until you hit Review, and then you get a draft to read.</p>
 <h2 class="section-title">Start new work</h2>
 <div class="guide-grid">${card('discover','Read-only')}${card('launch','Publishes only if you allow')}${card('train','Publishes only if you allow')}${card('bootstrap','Updates the local skill library')}</div>
 <h2 class="section-title">Prefer chat? Use the same commands with your coding agent</h2>
 <p class="hint">Load <code>SKILL.md</code> from your Warp Speed checkout into Cursor, Codex or ChatGPT with coding tools, then type a command. Your agent uses its own model and account.</p>
 <div class="panel command-list">${commands.map(([c,d])=>`<div class="command-row"><code>${esc(c)}</code><span>${esc(d)}</span><button class="icon-button small" data-do="copy" data-text="${esc(c)}" aria-label="Copy ${esc(c)}" title="Copy">${icon('copy')}</button></div>`).join('')}</div>`;
}
/* Journey: demo frames are [station, status, caption, detail, findings, commits, landed layers]. */
const JOURNEY_MODES={
 autopilot:{kicker:'Full orbit',label:'Autopilot',facts:['Draft first, then ready for review','Warp Speed repairs and lands it'],arcs:[[1,6]],titles:['Retry webhook delivery on 5xx','Resilient streaming for long replies','Cache parsed DAGs between runs','Wait for sandbox readiness']},
 goal:{kicker:'Tight orbit',label:'Repair',facts:['Opens ready for review','Repairs until review is clear'],arcs:[[1,6]],titles:['Fix the flaky heartbeat test','Handle empty tool results','Guard against stale PID files']},
 chain:{kicker:'Constellation',label:'Chain',facts:['Five dependent PRs','Each layer lands in order'],arcs:[[1,4],[1,6]],titles:['Streaming gateway, layer by layer','Split the config loader into stages']}
};
/* Issue, repair and the commit happen locally; the push (after its pre-push hooks), CI, automated review, dispatched E2E
   and approval on GitHub. Repairing and testing locally are one loop, so local checks are lanes at Repair, and the hooks
   git runs inside a commit are lanes at Commit. A problem at any station from Push on loops back to Repair. */
/* Every station failure reads the same: "<Station> failed - <what>. Next: <step>." Next is left out when there is none. */
const failLine=(station,what,next='')=>`${station} failed - ${String(what).replace(/\.$/,'').replace(/^./,c=>c.toLowerCase())}.${next?` Next: ${next}.`:''}`;
const JOURNEY_STATIONS=[['search','Issue','origin'],['wrench','Repair','local + checks'],['commit','Commit','local + hooks'],['up','Push','pre-push hooks'],['github','CI','hosted'],['layers','Images','build + activation'],['eye','PR Advisor','after CI'],['pr','Exit draft','once per PR'],['scan','CodeRabbit','after ready'],['rocket','E2E','selected per PR'],['user','Approval','people and merge rules'],['merge','Land','']];
// A push starts CI and Images together; the Advisor follows CI, and leaving draft starts CodeRabbit, beside which the dispatched E2E runs.
const JS={issue:0,change:1,local:1,commit:2,push:3,ci:4,images:5,review:6,ready:7,rabbit:8,e2e:9,queue:10,main:11},PARALLEL=[JS.ci,JS.images];
// The stations drawn in one box because they run at once: a push starts CI and Images, and the dispatched E2E runs beside
// CodeRabbit's review instead of waiting for it.
const JL_GROUPS=[[PARALLEL,n=>`A push starts ${n} at the same time.`],[[JS.rabbit,JS.e2e],n=>`${n} run at the same time: E2E is dispatched without waiting for CodeRabbit.`]];
const JL_LAST=JOURNEY_STATIONS.length-1,JL_SPAN=JL_LAST+1,JL_SELF=JL_SPAN,JL_STEP=100/JL_SPAN;
/* A station a project does not use (no Advisor on its branch, say) is left off its journey, and the others spread over
   the track. Positions are station numbers, fractional while the orb flies; jlFrac turns one into a share of the track. */
let jlHidden=new Set();
const parShown=()=>PARALLEL.filter(i=>!jlHidden.has(i));
function jlFrac(u){
 if(!jlHidden.size)return u/JL_SPAN;
 const shown=[...Array(JL_SPAN+1).keys()].filter(i=>!jlHidden.has(i)),last=shown.length-1;
 if(jlHidden.has(u))u=shown.find(i=>i>u)??JL_SPAN;
 const k=shown.findIndex((v,i)=>u<=v||i===last);if(k<=0)return 0;
 const a=shown[k-1],b=shown[k];return (k-1+Math.min(1,(u-a)/(b-a)))/last;
}
const JOURNEY_BEAT=2600,JOURNEY_HOLD=3600;
/* Constellation geometry: stations sit on one horizontal line at JL_Y. Orbit arcs are laid out in pixels (jlLayout) so they
   leave from the upper-left facet of the source gem and arrive, with an arrowhead, at the top tip of the destination gem. */
const JL_H=210,JL_Y=148,JL_ARROW=7;
/* Each journey root keeps its own orb position, animation frame and timers. */
const jlRoots=new Map();
/* "x/y passed" on the Checks and CI stations counts up from 1 to x the first time a result shows, so a failure visibly stops
   short of y. Each station remembers the result it counted, so re-renders and repeat frames show the final value at once. */
const jlCounted=new Map();
function jlCountUp(sub,key,text,tone){
 const m=/^(\d+)\/(\d+)( passed.*)$/.exec(text||'');
 sub.classList.remove('jl-pass','jl-fail','jl-warn');
 if(!m)return false;
 const done=Number(m[1]),total=m[2],rest=m[3],final=()=>{sub.textContent=text;sub.classList.add(tone?`jl-${tone}`:done===Number(total)?'jl-pass':'jl-fail');};
 if(jlCounted.get(key)===text||done<2||matchMedia('(prefers-reduced-motion: reduce)').matches){jlCounted.set(key,text);final();return true;}
 if(sub.dataset.counting===text)return true;
 jlCounted.set(key,text);sub.dataset.counting=text;
 const ms=Math.min(1600,300+done*40),start=performance.now();
 const tick=now=>{if(sub.dataset.counting!==text||!sub.isConnected)return;const p=Math.min(1,(now-start)/ms),n=Math.max(1,Math.round(1+(done-1)*(1-Math.pow(1-p,2))));
  sub.textContent=`${n}/${total}${rest}`;if(p<1)requestAnimationFrame(tick);else{delete sub.dataset.counting;final();}};
 sub.textContent=`1/${total}${rest}`;requestAnimationFrame(tick);
 return true;
}
/* PR, CI and Review open like a dynamic island. Their gates or check categories run side by side, so they are stacked
   lanes off one fork under the station: the journey orb drops to the fork, one dot per lane races to that lane's gem, the
   dots gather back at the fork and the orb rises into the station. CI lanes follow their checks' real timeline (scaled to
   a few seconds) and its count rises as checks actually completed; readiness gates carry no timing, so they arrive
   together. Stations near the right edge open their lanes to the left. Page refreshes rebuild the journey markup, so every
   step repaints the island on the current copy from its saved progress. Returns how long the visit takes. */
// Must match .jl-island-pill and .jl-lane in styles.css.
const ISLAND={top:70,fork:30,lane:58,gap:44},islandLaneY=k=>ISLAND.lane+k*ISLAND.gap;
// Finished lanes hold for LANE_HOLD before they gather back, long enough to read every lane's result.
const LANE_HOLD=4500;
const islandTimes=(s=1,gates=false)=>{const t={drop:460,fan:900,race:1350,raceMs:gates?2200:4500};t.gather=t.race+t.raceMs+LANE_HOLD;t.merge=t.gather+650;t.home=t.merge+250;t.closing=t.home+550;t.close=t.closing+250;t.total=t.close+500;
 for(const k in t)t[k]=Math.round(t[k]*s);return t;};
const islandMsFor=(cats,s=1)=>cats?.length?islandTimes(s,cats.every(c=>c.gate)).total:0;
const SPLIT=['fan','race','gather'],LANES_SHOWN=['drop','fan','race','gather','merge'];
const stationX=i=>`${jlFrac(i)*100}%`;
const islandX=st=>`${st.step===JL_STEP?jlFrac(st.station)*100:st.station*st.step}%`;
function islandOrb(st){return {x:0,y:["open","home","closing"].includes(st.phase)?JL_Y:JL_Y+ISLAND.top+ISLAND.fork};}
/* Every station with lanes counts the same way: each lane counts its checks, a gate counts once, and a workflow run
   counted in jobs (a review gate, a dispatched E2E run) counts once as a run. Skipped checks and lanes that did not run
   are left out of the count and named after it, because skipped is neither passed nor failed. The station reads
   "n/total checking" while the lanes run and "passed/total passed" after, before and after the island alike. */
const laneSize=c=>c.state==='skip'||c.info?0:c.unit?1:Math.max(1,c.ran||0);
const lanePassed=c=>c.state==='skip'||c.info?0:c.unit?(c.state==='pass'?1:0):c.ran>0?Math.min(c.passed||0,c.ran):c.state==='pass'?1:0;
const laneTally=cats=>({passed:cats.reduce((t,c)=>t+lanePassed(c),0),total:cats.reduce((t,c)=>t+laneSize(c),0)});
// A lane with no local record at all says nothing about this PR, and a job its workflow skipped by design was never due,
// so neither is counted as "not run". A lane waiting for something to start is named, not counted as checking.
const laneAside=cats=>{const idle=cats.filter(c=>c.gate&&c.state==='skip'&&!['no record','skipped'].includes(c.word)).length,wait=cats.filter(c=>c.state==='run'&&c.waiting).length;
 // Station captions fit one line; skipped counts are in the hover and the lanes.
 return [idle&&`${idle} not run`,wait&&!cats.some(c=>c.state==='run'&&!c.waiting)&&`${wait} waiting`].filter(Boolean).join(', ');};
const laneSummary=cats=>{const {passed,total}=laneTally(cats);return `${passed}/${total} passed`;};
// Counts the way laneSize does: a gate or a run counted in jobs is one, a check category is its checks.
const laneCount=(cats,state,key)=>cats.reduce((t,c)=>t+(c.state==='skip'||state==='run'&&c.waiting?0:c.gate||c.unit?(c.state===state?1:0):(c[key]||0)),0);
// CodeRabbit's lanes are its open findings, plus one saying when it has not fully reviewed this head.
const rabbitOnly=cats=>cats.some(c=>c.finding)&&cats.every(c=>c.finding||c.coverage);
const e2eFailedEarlier=cats=>(cats||[]).filter(c=>c.stale&&c.lastState==='failed').length;
const laneCaption=cats=>{if(cats.length&&rabbitOnly(cats)){const n=cats.filter(c=>c.finding).length,minor=cats.every(c=>c.coverage||c.state==='warn');
  return `${n} ${minor?'minor':n===1?'finding':'findings'}${cats.some(c=>c.coverage)?' · coverage incomplete':''}`;}
 // Dispatched E2E add up their tests across sets, so the station reads like the sets' own summaries.
 const sets=cats.filter(c=>String(c.id).startsWith('dispatch-')&&!c.stale&&c.unit==='tests');
 // A set whose last run failed on an earlier head has no newer result, so the station says so rather than going blank.
 const earlier=e2eFailedEarlier(cats);
 if(earlier&&cats.every(c=>String(c.id).startsWith('dispatch-'))){const live=cats.filter(c=>!c.stale),n=st=>live.filter(c=>c.state===st).length;
  return [`${earlier} failed earlier`,n('fail')&&`${n('fail')} failed`,n('run')&&`${n('run')} running`,n('pass')&&`${n('pass')} passed`].filter(Boolean).join(' · ');}
 if(sets.length&&cats.every(c=>String(c.id).startsWith('dispatch-'))){const sum=k=>sets.reduce((t,c)=>t+(c[k]||0),0);return `${sum('passed')} passed · ${sum('failed')} failed · ${sum('running')} running`;}
 const {passed,total}=laneTally(cats),aside=laneAside(cats);
 if(cats.length===1&&/^\d+ open$/.test(cats[0].word||''))return cats[0].word;
 // One failed gate names what failed rather than counting it.
 const gone=cats.filter(c=>c.state==='fail');if(gone.length===1&&gone[0].gate&&gone[0].word&&!cats.some(c=>c.state==='run'))return gone[0].word;
 // A station whose only check is a warning says what it found, since "0/1 passed" reads as a failure; the issue station names its issue.
 const counted=cats.filter(c=>!c.info);if(counted.length===1&&counted[0].gate&&(counted[0].state==='warn'||counted[0].id==='issue')&&counted[0].word)return counted[0].word;
 if(!total){const words=[...new Set(cats.map(c=>c.word||'skipped'))];return words.length===1?(words[0]==='no record'?'no Warp Speed evidence':words[0]):'not run';}
 // A failure is final while the rest still run, so it shows before the count finishes.
 const failed=laneCount(cats,'fail','failed'),running=laneCount(cats,'run','running'),waiting=cats.filter(c=>c.state==='run'&&c.waiting).length;
 if(failed)return total?`${failed} of ${total} failed`:`${failed} failed`;
 const stale=cats.filter(c=>c.stale).length;
 if(stale&&!failed&&!running)return `${stale} need rerun${passed?`, ${passed}/${total} passed`:''}`;
 // Once every counted lane passed, lanes that did not run are left to the hover.
 // Dispatched E2E are runs, not checks, so they read as running.
 const busy=cats.every(c=>String(c.id).startsWith('dispatch-'))?'running':'checking';
 // With a side note the count drops its verb so the caption fits one station label: "42/43 · 1 waiting".
 return aside&&passed<total?`${passed}/${total} · ${aside}`:`${passed}/${total} ${running?busy:'passed'}`;};
// A lane that was skipped or has no record ran nothing, so it neither passes nor holds back a station whose other lanes passed.
const laneTone=cats=>{const ran=cats.filter(c=>c.state!=='skip'&&!c.info);
 if(cats.length&&cats.every(c=>c.stale))return '';
 return cats.some(c=>c.state==='fail')?'fail':cats.some(c=>c.state==='run')?'':ran.length&&ran.every(c=>c.state==='pass')?'pass':'warn';};
// CodeRabbit skips drafts unless a repository opts in, so on a draft its empty row says what it waits for.
const parLine=(cats,draftRabbit)=>{if(!cats?.length)return [draftRabbit?'waits for ready for review':'not started','none'];
 const tone=cats.some(c=>c.state==='run')?'run':laneTone(cats)||'run';
 if(rabbitOnly(cats))return [laneCaption(cats),tone];
 if(cats.length===1&&cats[0].gate)return [String(cats[0].word||cats[0].state).replace(/^./,c=>c.toUpperCase()),tone];
 const {passed,total}=laneTally(cats),running=laneCount(cats,'run','running'),failed=laneCount(cats,'fail','failed');
 const parts=total?[[`${passed}/${total} passed`,'pass'],failed&&[`${failed} failed`,'fail'],running&&[`${running} running`,'run']].filter(Boolean):[[laneCaption(cats),tone]];
 return [parts.map(p=>p[0]).join(' · '),tone,parts];};
const islandText=c=>{if(c.gate)return c.word;if(c.state==="skip")return "skipped";const u=c.unit?` ${c.unit}`:'';if(c.state==="run")return `${c.passed}/${c.ran}${u} · ${c.failed?`${c.failed} failed`:`${c.running} running`}`;
 const failed=c.failed||(c.state==="fail"?Math.max(1,c.ran-c.passed):0);
 return !failed?`${c.passed}/${c.ran}${u} passed`:c.passed?`${c.passed}/${c.ran}${u} · ${failed} failed`:`${failed}${u} failed`;};
const islandTitle=c=>c.finding?c.reason:c.whereNote||"";
const laneTitle=c=>c.gate?`${c.name}: ${c.word}. ${c.reason||""}`.trim():`${c.name}: ${c.passed} passed${c.failed?`, ${c.failed} failed`:""}${c.running?`, ${c.running} running`:""}${c.skipped?`, ${c.skipped} skipped`:""}${c.mins?`. ${c.state==="run"?"Running for":"Took"} ${c.mins}.`:""}${c.reason?` ${c.reason}`:""}`;
// Lanes in one E2E area share a color, so the tests that cover an area read as one group.
// Not red or green: those already mean failed and passed on the same lane.
const E2E_AREA_COLORS=['#7c3aed','#0891b2','#d97706','#2563eb','#c026d3','#0d9488','#4f46e5','#a16207'];
// An E2E job named "Area: test" belongs to that area; its lane shows the area as a colored tag and the test as its label.
const withArea=(c,station)=>{if(c.area||station!==JS.e2e||c.stale||/^(Selected|Dispatched) E2E/i.test(c.name||''))return c;const m=/^([A-Z][^:]{1,29}):\s*(.+)$/.exec(c.name||'');if(!m)return c;const rest=m[2].replace(/\s+\/\s+.*$/,'');return {...c,area:m[1],label:rest.length>36?`${rest.slice(0,35)}…`:rest};};
// E2E lanes grouped by area, in the order areas first appear, each lane carrying its area's color.
const byArea=cats=>{const l=(cats||[]).map(c=>withArea(c,JS.e2e)),areas=[...new Set(l.map(c=>c.area).filter(Boolean))];
 return [...l.filter(c=>!c.area),...areas.flatMap((a,k)=>l.filter(c=>c.area===a).map(c=>({...c,areaColor:E2E_AREA_COLORS[k%E2E_AREA_COLORS.length]})))];};
// Lanes that explain a decision open a window instead of a tooltip, keyed by lane and PR.
const laneDetails=new Map();
const laneOpen=c=>{if(!c.detail)return '';const key=`${c.id}:${c.detail.num}`;laneDetails.set(key,c);return ` data-do="laneDetail" data-key="${esc(key)}" role="button" tabindex="0" aria-label="${esc(`${c.name}: ${c.word}. Show why`)}"`;};
const islandLanes=st=>{const cats=st.cats,color=a=>cats.find(c=>c.area===a)?.areaColor||E2E_AREA_COLORS[0];
 return cats.map((c,k)=>`<li class="jl-lane is-${c.state}${c.area?' has-area':''}${c.slots?.length?' has-slots':''}${c.detail||c.act?' has-detail':''}" style="top:${islandLaneY(k)}px${c.area?`;--area:${color(c.area)}`:''}"${c.detail?laneOpen(c):c.act?` data-do="${esc(c.act)}" data-id="${esc(c.prId)}" role="button" tabindex="0" title="${esc(c.reason||'')}"`:` title="${esc(islandTitle(c)||c.reason||'')}"`}><span class="jl-gem">${icon(c.icon||CI_ICON[c.id]||"check")}</span><span class="jl-lane-label">${k===0&&c.caption?`<span class="jl-slot-legend">${esc(c.caption)}</span>`:''}<b>${c.area?`<i class="jl-area">${esc(c.area)}</i>`:''}${esc(c.label)}${c.where||c.mins||c.note?`<em>${esc([c.where,c.mins||c.note].filter(Boolean).join(" · "))}</em>`:""}</b><small></small>${c.slots?.length?`<span class="jl-slots" aria-label="${esc(slotsSaid(c.slots))}">${c.slots.map(x=>`<span class="jl-slot is-${x.k} is-${x.tone}">${icon(SLOT_ICON[x.k])}<b>${esc(x.text)}</b>${x.run?`<i class="jl-slot-run is-${x.run.tone}">E2E ${esc(x.run.text)}</i>`:''}</span>`).join('')}</span>`:''}</span><i class="jl-lane-track"><i class="jl-lane-lit"></i></i></li>`).join("");};
const islandDots=st=>st.cats.map(c=>`<i class="jl-lane-dot is-${c.state} ${c.state==="skip"?"skip":""}"${c.areaColor?` style="--area-tone:${c.areaColor}"`:''}><i class="jl-lane-core"></i>${c.id==="coderabbit"?`<span class="jl-lane-bat jl-lane-rabbit">${RABBIT_SVG}</span>`:`<span class="jl-lane-bat">${BAT_SVG}</span>`}<span class="jl-lane-bug">${LADYBUG_SVG}</span></i>`).join("");
const islandOpen=st=>Boolean(st&&st.phase!=="closed");
// A station whose lanes are still running, none failed, reads as running even when trouble elsewhere colors the PR.
const lanesRunning=cats=>Boolean(cats?.some(c=>c.state==="run")&&!cats.some(c=>c.state==="fail"));
const stationLabel=(cur,i)=>{const el=cur.querySelectorAll(".jl-station")[i];return {el,sub:el?.querySelector(".jl-label small")};};
function islandLabel(cur,st,final=false){
 const {el,sub}=stationLabel(cur,st.station);if(!sub)return;
 delete sub.dataset.counting;sub.classList.remove("jl-pass","jl-fail","jl-warn");
 if(final){const p=st.prev;el.classList.toggle("where",p.where);sub.textContent=stationShort(p.text);sub.className=p.cls;return;}
 const back=["merge","home","closing"].includes(st.phase);
 // Gates carry no timing, so a station of finished gates shows its result at once rather than counting up.
 const finished=!st.running&&(st.tau>=1||back||st.cats.every(c=>c.gate))||!st.total;
 el.classList.add("where");sub.textContent=finished?st.prev.text:`${st.count}/${st.total} ${st.cats.every(c=>String(c.id).startsWith('dispatch-'))?'running':'checking'}`;
 if(finished&&st.prev.cls)sub.classList.add(st.prev.cls);
}
// Room for the lane labels: the longest name with its note, so a long E2E job name stays inside the island.
function laneRoom(cats){
 const ctx=laneRoom.ctx||(laneRoom.ctx=document.createElement('canvas').getContext('2d')),family=getComputedStyle(document.body).fontFamily;
 const width=(text,font)=>{ctx.font=`${font} ${family}`;return ctx.measureText(text).width;};
 const need=c=>{const note=[c.where,c.mins||c.note].filter(Boolean).join(' · ');return width(`${c.area?`${c.area} `:''}${c.label||''}`,'620 12px')+(note?6+width(note,'500 11px'):0);};
 return Math.round(Math.min(340,Math.max(210,...cats.map(need))+24));
}
// Lane bars, dots, counts and the station label at the island's current point in the timeline.
// The lane gem's rounded tip sits LANE_TIP px from its centre; lanes end there and a finished dot parks with its edge on it.
const LANE_TIP=16,LANE_DOT_R=6,LANE_START=8;
function islandLanePaint(cur,st){
 const isl=cur.querySelector(".jl-island");if(!isl)return;
 const lanes=isl.querySelectorAll(".jl-lane"),dots=isl.querySelectorAll(".jl-lane-dot"),tw=Math.max(0,st.tw-LANE_TIP-LANE_DOT_R),lit=Math.max(0,st.tw-LANE_TIP-LANE_START),dir=st.flip?-1:1,phase=st.phase;
 st.tau=phase==="race"?st.tau:SPLIT.indexOf(phase)>1||["merge","home","closing"].includes(phase)?1:0;
 const tau=st.tau,racing=phase==="race"||tau>=1;let sum=0;
 st.cats.forEach((c,k)=>{
  // Each dot lands on its lane's gem when that lane finished; one still running stops short of it, and one waiting on someone stays at the fork.
  const reach=c.waiting?0:c.state==="run"?.86*tau:c.end>0?Math.min(1,tau/c.end):tau>0?1:0,p=racing?c.ticks.filter(t=>t<=tau+1e-9).length:0,f=racing?c.fticks.filter(t=>t<=tau+1e-9).length:0,done=racing&&c.state!=="skip"&&tau>=c.end-1e-9;
  sum+=c.unit?(done?lanePassed(c):0):c.ran>0?Math.min(p,c.ran):done?lanePassed(c):0;
  const li=lanes[k];if(li){
   li.querySelector(".jl-lane-lit").style.transform=`scaleX(${lit?reach:0})`;li.classList.toggle("on",done||c.state==="skip"&&phase!=="drop");li.classList.toggle("live",racing&&!done&&c.state!=="skip");
   const s=li.querySelector("small"),text=c.state==="skip"?((c.gate||c.stale)&&c.word||"skipped"):done?islandText(c):phase==="drop"?"":c.waiting?"waiting":c.gate?(c.state==="run"?"checking":""):`${p}/${c.ran}${f?` · ${f} failed`:""}`;
   if(done&&c.state==="pass"&&c.who?.length&&!st.thanked&&!reducedMotion()){st.thanked=true;thanksBurst(li.querySelector(".jl-gem"),pageStyle(),c.who);}
   if(s.dataset.text!==text){s.dataset.text=text;s.innerHTML=esc(text).replace(/\b\d+ failed\b/,m=>`<em class="jl-failn">${m}</em>`);}s.classList.toggle("jl-pass",done&&c.state==="pass");s.classList.toggle("jl-fail",done&&c.state==="fail");s.classList.toggle("jl-warn",done&&c.state==="warn");
  }
  const d=dots[k];if(d){
   const at=phase==="fan"?[0,islandLaneY(k)]:phase==="race"?[dir*reach*tw,islandLaneY(k)]:[0,ISLAND.fork];
   d.style.translate=`${at[0]}px ${at[1]}px`;d.classList.toggle("rest",phase==="race"&&done);
  }
 });
 st.count=sum;islandLabel(cur,st);
}
function jlIslandPaint(root){
 const st=jlRoot(root).island,cur=document.getElementById(root.id)||root,isl=cur.querySelector(".jl-island");
 if(!st||!isl)return null;
 const track=cur.querySelector(".jl-track"),orb=cur.querySelector(".jl-orb");
 if(isl.dataset.num!==st.id){
  const fresh=Boolean(isl.dataset.built);isl.dataset.num=st.id;isl.dataset.built="1";
  if(!fresh&&st.phase!=="open")track.classList.add("island-restore");
  isl.querySelector(".jl-island-lanes").innerHTML=islandLanes(st);isl.querySelector(".jl-island-dots").innerHTML=islandDots(st);
 }
 const sx=islandX(st);
 isl.style.left=sx;isl.classList.toggle("flip",st.flip);isl.classList.toggle("tone-amethyst",lanesRunning(st.cats));
 for(const el of [isl,track]){el.style.setProperty("--n",st.cats.length);el.style.setProperty("--tw",`${st.tw}px`);}isl.style.setProperty("--room",`${st.room||210}px`);
 if(track.classList.contains("island-restore"))requestAnimationFrame(()=>requestAnimationFrame(()=>cur.querySelector(".jl-track")?.classList.remove("island-restore")));
 track.classList.toggle("island-open",st.phase!=="closed");
 isl.classList.toggle("open",islandOpen(st));isl.classList.toggle("ready",LANES_SHOWN.includes(st.phase));
 isl.classList.toggle("split",SPLIT.includes(st.phase));isl.classList.toggle("racing",st.phase==="race");
 islandLanePaint(cur,st);
 if(orb){glideRelease(orb);const o=islandOrb(st);orb.classList.remove("flying","rev");orb.classList.add("jl-diving");orb.classList.toggle("jl-split",SPLIT.includes(st.phase));orb.style.opacity="";orb.style.left=sx;orb.style.top=`${JL_Y}px`;orb.style.translate=`${o.x}px ${o.y-JL_Y}px`;}
 return {cur,isl};
}
function jlIslandClose(root){
 const lane=jlRoot(root),cur=document.getElementById(root.id)||root,isl=cur.querySelector(".jl-island");
 const orb=cur.querySelector(".jl-orb.jl-diving"),was=lane.island;
 if(orb){glideRelease(orb);orb.classList.remove("jl-split");orb.style.opacity="";orb.style.translate="";if(was&&lane.orbAt==null){orb.style.left=islandX(was);orb.style.top=`${islandOrb({...was,phase:"home"}).y}px`;}else{const home=lane.orbAt??was?.station??JS.ci;orb.style.left=stationX(home);orb.style.top=`${JL_Y}px`;}setTimeout(()=>{if(!lane.island)orb.classList.remove("jl-diving");},520);}
 if(was){cancelAnimationFrame(was.raf);islandLabel(cur,was,true);if(was.prev.text)jlCounted.set(was.key,was.prev.text);}
 (lane.islandTimers||[]).forEach(clearTimeout);lane.islandTimers=[];lane.island=null;lane.islandEnd=0;
 if(!isl)return;
 isl.classList.remove("open","ready","split","racing");delete isl.dataset.num;cur.querySelector(".jl-track")?.classList.remove("island-open");
}
const jlIslandBusy=(root,num)=>{const st=jlRoot(root).island;return Boolean(st&&st.num===num&&st.phase!=="closed");};
// Lanes that ran come first (failed, then passed, then still running); skipped and not-run lanes sink to the bottom.
const LANE_ORDER={fail:0,pass:1,warn:2,run:3,skip:4};
const laneRank=c=>c.stale?5:LANE_ORDER[c.state]??4;
// Closing the lanes restores the caption the frame gave the station ("2 blocking findings"), not a recount of its lanes.
function islandPrev(root,station,cats,t){
 const sub=root.querySelector(`.jl-station[data-station="${station}"] small`),own=sub&&!sub.dataset.counting&&sub.textContent&&sub.textContent!==sub.dataset.sub?sub.textContent:'';
 const cls=own?[...sub.classList].find(c=>/^jl-(pass|fail|warn)$/.test(c))||'':t?`jl-${t}`:"";
 return {text:own||laneCaption(cats),where:true,cls};
}
function jlIsland(root,cats,{speed=1,num="",station=JS.ci,step=JL_STEP}={}){
 jlIslandClose(root);
 // Lanes of one E2E area stay together; within a group, and everywhere else, they sort by state.
 const groups=[...new Set((cats||[]).map(c=>c.area).filter(Boolean))],group=c=>c.area?1+groups.indexOf(c.area):0;
 cats=cats&&[...cats].sort((a,b)=>Boolean(a.last)-Boolean(b.last)||group(a)-group(b)||laneRank(a)-laneRank(b));
 // One lane only repeats its station, so lanes open when there are several or when each is a finding worth reading.
 if(!root.querySelector(".jl-island")||!(cats?.length>1||cats?.some(c=>c.finding))||reducedMotion())return 0;
 Object.assign(root.querySelector(".jl-island").style,{left:`${station*step}%`,top:`${JL_Y+ISLAND.top}px`});
 const lane=jlRoot(root),timers=lane.islandTimers,gates=cats.every(c=>c.gate),T=islandTimes(speed,gates);
 // The lanes run from the station to each gem, leaving room for its label after it; near the right edge they run left.
 const room=cats.some(c=>c.slots?.length)?370:laneRoom(cats),W=root.querySelector(".jl-inner")?.clientWidth||900,frac=step===JL_STEP?jlFrac(station):station*step/100,right=W*(1-frac)-room,left=W*frac-room,flip=right<200&&left>right;
 const tw=Math.round(Math.max(120,Math.min(320,flip?left:right)));
 const running=cats.some(c=>c.state==="run"),{total}=laneTally(cats),t=laneTone(cats);
 const st=lane.island={running,cats,room,num:String(num),id:`${num}:${station}`,station,step,flip,phase:"open",tau:0,tw,count:0,total,key:`${root.dataset.key||"guide"}:${num}:${station}`,
  prev:islandPrev(root,station,cats,t)};
 const later=(ms,fn)=>timers.push(setTimeout(()=>{if(lane.island===st)fn();},ms));
 const phase=p=>()=>{st.phase=p;jlIslandPaint(root);};
 jlIslandPaint(root);
 later(T.drop,phase("drop"));
 later(T.fan,phase("fan"));
 later(T.race,()=>{st.phase="race";st.tau=0;jlIslandPaint(root);const t0=performance.now();
  const tick=now=>{if(lane.island!==st||st.phase!=="race")return;st.tau=Math.min(1,(now-t0)/T.raceMs);islandLanePaint(document.getElementById(root.id)||root,st);if(st.tau<1)st.raf=requestAnimationFrame(tick);};
  st.raf=requestAnimationFrame(tick);});
 later(T.gather,phase("gather"));
 later(T.merge,phase("merge"));
 later(T.home,()=>{phase("home")();jlPing(document.getElementById(root.id)||root,station);});
 later(T.closing,phase("closing"));
 later(T.close,()=>jlIslandClose(root));
 lane.islandEnd=Date.now()+T.total;
 return T.total;
}
function jlRoot(root){const key=root.dataset.key||'guide';if(!jlRoots.has(key))jlRoots.set(key,{orbAt:null,raf:0,markTimer:0,diffs:new Map()});return jlRoots.get(key);}
function jlGeom(root){
 const inner=root.querySelector('.jl-inner'),gem=root.querySelector('.jl-gem');
 return {W:inner?.clientWidth||1000,r:gem?gem.offsetWidth*Math.SQRT1_2+1:27,Y:JL_Y,H:JL_H,k:1};
}
function jlArcControl(a,b,idx,{W,r,Y=JL_Y,k=1}){
 const tip=Y-r,d=r*.62,xa=jlFrac(a)*W,xb=jlFrac(b)*W;
 return {x0:xb-d,y0:tip+d,x3:xa,y3:tip-JL_ARROW,peak:tip-(18+Math.abs(b-a)*5+idx*12)*k};
}
function jlArcPath(a,b,idx,g){const c=jlArcControl(a,b,idx,g);return `M${c.x0} ${c.y0} C${c.x0} ${c.peak} ${c.x3} ${c.peak} ${c.x3} ${c.y3}`;}
// While CI and Images run together, a dashed line rises from each one still running and the two merge into one under the
// ticket; with one still running, one line runs from it to the ticket.
function jlParFork(root,g=jlGeom(root)){
 const path=root.querySelector('.jl-fork'),stage=root.querySelector('.jl-stage'),box=root.querySelector('.jl-rider');if(!path||!stage)return;path.ownerSVGElement?.setAttribute('viewBox',`0 0 ${g.W} ${g.H}`);
 const busy=stage.classList.contains('in-par')?jlRoot(root).par?.busy||[]:[];stage.classList.toggle('forked',busy.length>0);
 if(!busy.length||!box){path.setAttribute('d','');return;}
 const top=box.offsetTop+box.offsetHeight,tip=g.Y-g.r-3,xs=busy.map(i=>jlFrac(i)*g.W),xt=xs.reduce((a,b)=>a+b,0)/xs.length;
 if(xs.length===1){path.setAttribute('d',`M${xt} ${top}V${tip}`);return;}
 // A short stem under the ticket, then each branch curves out to its station and drops straight to it, either side of
 // the group's label.
 const ym=top+Math.min(13,(tip-top)*.32),out=Math.min(13,(tip-ym)*.55);
 path.setAttribute('d',`M${xt} ${top}V${ym}`+xs.map(x=>`M${xt} ${ym}C${xt} ${ym+out*.6} ${x} ${ym+out*.2} ${x} ${ym+out}V${tip}`).join(''));
}
function jlLayout(root){
 const g=jlGeom(root),svg=root.querySelector('.jl-orbits');if(!svg)return g;
 svg.setAttribute('viewBox',`0 0 ${g.W} ${g.H}`);
 svg.querySelectorAll('[data-arc]').forEach(p=>{const [a,b]=p.dataset.arc.split('-').map(Number);p.setAttribute('d',jlArcPath(a,b,Number(p.dataset.idx),g));});
 root.querySelectorAll('.jl-arrow').forEach(el=>{el.style.top=`${g.Y-g.r}px`;}); const pin=root.querySelector('.jl-pin'),box=root.querySelector('.jl-rider');
 if(pin&&box){const top=box.offsetTop+box.offsetHeight;pin.style.top=`${top}px`;pin.style.height=`${Math.max(0,g.Y-g.r-top-3)}px`;}
 jlParFork(root,g);
 return g;
}
addEventListener('resize',()=>document.querySelectorAll('.jl-journey').forEach(jlLayout));
// The ping restarts once a frame has drawn without it; reading layout to restart it now would stall a flight passing the station.
function jlPing(root,i){const el=root.querySelectorAll('.jl-station')[i];if(!el)return;el.classList.remove('ping');requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add('ping')));
 const key=root.dataset.rj;if(key&&rjCfg(key)?.ignite===i&&root.querySelector('.jl-stage')?.dataset.tone!=='ruby')el.classList.add('ignite');}
// The stage glow follows the orb on its own layer; a custom property on the stage would restyle and repaint all of it.
function jlSetLit(root,u){const from=Number(root.dataset.litFrom)||0,rect=root.querySelector('.jl-lit-clip rect');rect?.setAttribute('x',from*1000);rect?.setAttribute('width',Math.max(0,Math.max(0,u,Number(root.dataset.litMin)||0)-from)*1000);const glow=root.querySelector('.jl-glow i');if(glow)glow.style.left=`${u*100}%`;}
/* A flight moves the orb, its trail, the pin and the ticket with translate from where it began, so the compositor glides
   them at subpixel precision; left and top snap to whole pixels and lay the track out again every frame. An orb still
   gliding back from an island starts the flight where it is and eases into the rail. */
const glideEls=r=>({r,rider:r.querySelector('.jl-rider'),pin:r.querySelector('.jl-pin'),orb:r.querySelector('.jl-orb'),trail:[...r.querySelectorAll('.jl-trail i')]});
function glideStart(E,p,orbOn,measure=true){
 const G={x:p.x,y:p.y,W:E.r.querySelector('.jl-inner')?.clientWidth||1000,RW:E.rider?.offsetWidth||0,ox:0,oy:0};
 const was=measure&&orbOn&&E.orb?.classList.contains('jl-diving')?E.orb.getBoundingClientRect():null;
 if(E.rider){E.rider.style.setProperty('--x',p.x);E.rider.style.translate='';}
 if(E.pin){E.pin.style.left=p.x+'%';E.pin.style.translate='';}
 for(const el of E.trail){el.style.left=p.x+'%';el.style.top=p.y+'px';el.style.translate='';}
 if(E.orb&&orbOn){
  E.orb.classList.remove('jl-diving','jl-split');E.orb.style.translate='';E.orb.style.left=p.x+'%';E.orb.style.top=p.y+'px';E.orb.glide={x:p.x,y:p.y};
  if(was){const now=E.orb.getBoundingClientRect();G.ox=was.left-now.left;G.oy=was.top-now.top;}
 }
 return G;
}
// A journey rebuilt mid-flight shows its orb and trail flying at once, not fading in from hidden.
function glideAdopt(r){
 const els=[r.querySelector('.jl-orb'),r.querySelector('.jl-trail')].filter(Boolean);
 for(const el of els){el.style.transition='none';el.classList.add('flying');}
 requestAnimationFrame(()=>requestAnimationFrame(()=>{for(const el of els)el.style.transition='';}));
}
// An island taking the orb mid-flight first pins it where the flight has it, so the dive starts from there.
function glideRelease(orb){
 if(!orb?.glide)return;
 const {x,y}=orb.glide;orb.glide=null;
 orb.style.transition='none';orb.style.left=x+'%';orb.style.top=y+'px';orb.style.translate='';void orb.offsetLeft;orb.style.transition='';
}
function glideMove(E,G,p,raw,orbOn,trail){
 const px=x=>(x-G.x)/100*G.W,back=raw<.3?(1-raw/.3)**2:0;
 if(E.rider)E.rider.style.translate=`${(p.x-G.x)/100*(G.W-G.RW)}px 0`;
 if(E.pin)E.pin.style.translate=`${px(p.x)}px 0`;
 if(E.orb&&orbOn){
  if(!E.orb.glide){E.orb.classList.remove('jl-diving','jl-split');E.orb.style.left=G.x+'%';E.orb.style.top=G.y+'px';G.ox=G.oy=0;}
  E.orb.style.translate=`${px(p.x)+G.ox*back}px ${p.y-G.y+G.oy*back}px`;E.orb.style.opacity=p.o??'';E.orb.glide={x:p.x,y:p.y};
 }
 E.trail.forEach((el,i)=>{const h=trail[Math.min(trail.length-1,i*2)];if(h)el.style.translate=`${px(h.x)}px ${h.y-G.y}px`;});
}
function glideEnd(E,trail){
 for(const el of [E.rider,E.pin])if(el)el.style.translate='';
 if(E.orb?.glide){E.orb.style.translate='';E.orb.glide=null;}
 E.trail.forEach((el,i)=>{const h=trail[Math.min(trail.length-1,i*2)];el.style.translate='';if(h){el.style.left=h.x+'%';el.style.top=h.y+'px';}});
}
/* The page re-renders on fresh data, so a flight lives on the lane and a rebuilt journey adopts it instead of restarting or snapping. */
function jlAdopt(root){
 const fl=jlRoot(root).flight;if(!fl)return false;
 if(fl.root!==root){fl.root=root;glideAdopt(root);}
 return true;
}
/* A station the PR has not reached: the orb glides there for a look and comes back to where the PR is. */
// A station the PR has not reached shows its lanes when clicked (what is already known there), then the orb goes home.
function jlPeek(root,from,to,home,{cats=null,num=''}={}){
 const lane=jlRoot(root),wasReplay=Boolean(lane.replay);
 if(wasReplay){clearTimeout(lane.replayTimer);clearTimeout(lane.markTimer);lane.replay=null;}
 jlIslandClose(root);clearTimeout(lane.peekTimer);
 const cur=()=>document.getElementById(root.id)||root;
 lane.peek=true;
 const there=jlFly(root,from,to,false,.45,{mark:false});
 lane.peekTimer=setTimeout(()=>{
  const shown=cats?.length?jlIsland(cur(),cats,{num,station:to}):0;
  if(!shown)cur().querySelector('.jl-orb')?.classList.add('peeking');
  lane.peekTimer=setTimeout(()=>{
   cur().querySelector('.jl-orb')?.classList.remove('peeking');
   const back=jlFly(cur(),lane.orbAt??to,home,false,.45,{mark:false});
   lane.peekTimer=setTimeout(()=>{lane.peek=false;if(wasReplay)journeyApply(false);},back);
  },shown?shown+200:1100);
 },there);
}
/* A push starts CI, Images and CodeRabbit together: as the orb leaves Push, sparks fan out and reach all three at once. */
function jlFork(root,ms){
 const inner=root.querySelector('.jl-inner');if(!inner||reducedMotion())return;
 const W=inner.clientWidth,x=i=>jlFrac(i)*W,from=x(JS.push);
 PARALLEL.forEach((to,k)=>{
  const el=document.createElement('i');el.className='jl-spark';el.setAttribute('aria-hidden','true');el.style.left=`${from}px`;el.style.top=`${JL_Y}px`;inner.append(el);
  const h=k*16,frames=Array.from({length:13},(_,n)=>{const t=n/12;return {translate:`${(x(to)-from)*t}px ${-h*Math.sin(Math.PI*t)}px`,opacity:t>.9?(1-t)*10:1};});
  el.animate(frames,{duration:ms,easing:'cubic-bezier(.3,0,.25,1)'}).finished.then(()=>{el.remove();jlPing(root,to);},()=>el.remove());
 });
}
function jlFly(root,from,to,viaOrbit,speed=1,{mark=true}={}){
 const lane=jlRoot(root);
 if(from===to&&lane.flight?.to===to&&jlAdopt(root))return Math.max(1,lane.flight.dur-(performance.now()-lane.flight.t0));
 cancelAnimationFrame(lane.raf);lane.flight=null;
 const els=r=>({...glideEls(r),trailBox:r.querySelector('.jl-trail'),g:jlGeom(r)});
 let E=els(root);
 const place=p=>{E.rider?.style.setProperty('--x',p.x);if(E.pin)E.pin.style.left=p.x+'%';if(E.orb&&!lane.island){E.orb.style.left=p.x+'%';E.orb.style.top=p.y+'px';E.orb.style.opacity=p.o??'';}};
 const hist=[];let G=null;
 const end=()=>{lane.flight=null;glideEnd(E,hist);place({x:jlFrac(to)*100,y:E.g.Y});if(mark)jlSetLit(E.r,jlFrac(to));E.orb?.classList.remove('flying');E.trailBox?.classList.remove('flying');lane.orbAt=to;jlPing(E.r,to);};
 if(from===to||reducedMotion()||!E.rider){end();return 0;}
 const dur=(viaOrbit?1350:Math.min(1600,560+Math.abs(to-from)*300))*speed;
 /* The orb emerges from the gem centre, leaves along the rail (or from the gem's left point onto the orbit arc) and merges back into the destination gem. */
 const point=t=>{
  const g=E.g,Y=g.Y,u=(from+(to-from)*t)/JL_SPAN;
  if(!viaOrbit)return {x:jlFrac(u*JL_SPAN)*100,y:Y,u,o:t>.94?(1-t)/.06:1};
  const pct=px=>px/g.W*100,idx=Number(E.r.querySelector(`.jl-orbit[data-arc="${to}-${from}"]`)?.dataset.idx||0),c=jlArcControl(to,from,idx,g);
  const P=[[jlFrac(from)*g.W-g.r,Y],[jlFrac(from)*g.W-g.r,c.peak],[c.x3,c.peak],[c.x3,c.y3]];
  const bez=k=>{const m=1-k,w=[m*m*m,3*m*m*k,3*m*k*k,k*k*k];return {x:pct(w.reduce((s,v,i)=>s+v*P[i][0],0)),y:w.reduce((s,v,i)=>s+v*P[i][1],0)};};
  const lerp=(a,b,k)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k});
  if(t<.1)return {...lerp({x:jlFrac(from)*100,y:Y},bez(0),t/.1),u};
  if(t<.88)return {...bez((t-.1)/.78),u};
  return {...lerp(bez(1),{x:jlFrac(to)*100,y:Y},(t-.88)/.12),u,o:1-(t-.88)/.12};
 };
 E.orb?.classList.add('flying');E.orb?.classList.toggle('rev',to<from);E.trailBox?.classList.add('flying');
 const fl=lane.flight={root,to,dur,t0:performance.now()};
 G=glideStart(E,point(0),!lane.island);let passed=Math.floor(from),forked=!(mark&&!viaOrbit&&from<=JS.push&&to>JS.push);
 const frame=now=>{
  if(lane.flight!==fl)return;
  if(fl.root!==E.r){E=els(fl.root);G=glideStart(E,G,!lane.island,false);}
  if(!E.rider?.isConnected){lane.flight=null;return;}
  const raw=Math.min(1,Math.max(0,now-fl.t0)/dur),t=raw<.5?4*raw**3:1-(-2*raw+2)**3/2,p=point(t);
  hist.unshift(p);hist.length=Math.min(hist.length,E.trail.length*2);
  if(!forked&&p.u*JL_SPAN>=JS.push){forked=true;jlFork(E.r,Math.min(900,dur*.55));}
  glideMove(E,G,p,raw,!lane.island,hist);if(mark)jlSetLit(E.r,jlFrac(p.u*JL_SPAN));fl.at=p.u*JL_SPAN;
  if(mark&&!viaOrbit&&to>from){const k=Math.floor(p.u*JL_SPAN+1e-6),sts=E.r.querySelectorAll('.jl-station');while(passed<Math.min(k,to-1)){passed++;jlPing(E.r,passed);if(!sts[passed].classList.contains('off'))sts[passed].classList.add('done');}}
  if(raw<1)lane.raf=requestAnimationFrame(frame);else end();
 };
 lane.raf=requestAnimationFrame(frame);
 return dur;
}
const LIVE_FRESH=15*60e3,LIVE_RUN_RECENT=15*60e3;
const jl={agentTone:new Map(),mode:'autopilot',userMode:false,step:0,prev:0,playing:null,timer:0,cycle:0,landed:0,livePr:'',liveSeen:new Map()};
const liveLocal={items:[],observedAt:null,at:0,loading:false,github:null};

/* In motion: a running or recent Warp Speed run, or a local worktree on the PR branch with recent git activity. With all, every
   other open PR in scope follows as idle, placed at its real stage (the Workspace Live tab). */
function prRun(pr){return runsForPR(pr).find(r=>r.kind==='command'&&!sideRun(r)&&!r.issueTask&&(r.status==='running'||Date.now()-Date.parse(r.finishedAt||r.lastActivityAt||r.startedAt)<LIVE_RUN_RECENT));}
// PRs merged in the last week follow the open ones in Live, the same window as Recently closed starts with.
// PRs closed without merging follow those, over the same week.
function closedThisWeek(pr){
 // Records read before closedAt was fetched fall back to the last update, which a close always bumps.
 if(pr.state!=='CLOSED'||landed(pr)||!(Date.parse(pr.closedAt||pr.updatedAt)>=workspaceWeekStart()))return false;
 const login=connections.github?.login;return !login||!pr.author?.login||pr.author.login===login;
}
function landedThisWeek(pr){
 if(!landed(pr)||!(Date.parse(landedAt(pr))>=workspaceWeekStart()))return false;
 const login=connections.github?.login;return !login||!pr.author?.login||pr.author.login===login;
}
/* The board and dock share frames while the state, local activity and sign-in are the same, for a moment,
   since elapsed times in them move. The Workspace badge only needs the targets. */
let liveMemo={map:new Map()};
function liveEntries(p,{all=false}={}){
 const login=connections.github?.login;
 if(liveMemo.state!==state||liveMemo.runs!==state.runs||liveMemo.local!==liveLocal.items||liveMemo.login!==login||Date.now()-liveMemo.at>2000)liveMemo={state,runs:state.runs,local:liveLocal.items,login,at:Date.now(),map:new Map()};
 const key=`${p?.id||''}|${all}`;
 if(!liveMemo.map.has(key))liveMemo.map.set(key,withRenderReads(()=>liveList(p,all)));
 return [...liveMemo.map.get(key)];
}
function liveTargets(p,all){
 return withRenderReads(()=>readLiveTargets(p,all));
}
function readLiveTargets(p,all){
 const targets=renderReads.liveTargets||=new Map(),key=`${p?.id||''}|${all}`;
 if(targets.has(key))return targets.get(key);
 const out=[];
 if(!renderReads.localByPR){
  renderReads.localByPR=new Map();
  for(const item of [...liveLocal.items].sort((a,b)=>Date.parse(b.lastActivityAt)-Date.parse(a.lastActivityAt))){
   if(!renderReads.localByPR.has(item.prId))renderReads.localByPR.set(item.prId,item);
  }
 }
 for(const pr of state.prs){
  const owner=p||projectOf(pr);
  if(p?!inProject(pr,p):!owner)continue;
  if(!p&&offLine(pr,owner))continue;
  const run=prRun(pr);
  const local=renderReads.localByPR.get(pr.id);
  if(landedThisWeek(pr)){if(all||run)out.push({pr,run,local,motion:false,landing:true,running:false,at:landedAt(pr)});continue;}
  if(pr.state==='CLOSED'&&run?.status!=='running'){if(all&&closedThisWeek(pr))out.push({pr,run:null,local,motion:false,closed:true,running:false,at:pr.closedAt});continue;}
  const localLive=pr.state==='OPEN'&&localInMotion(local);
  if(run||localLive){out.push({pr,run,local,localLive,motion:true,running:run?.status==='running'});continue;}
  if(!all||pr.state!=='OPEN'||(!p&&owner.queueTracked===false))continue;
  out.push({pr,run:null,local,motion:false,running:false});
 }
 // Only the newest launch for each issue rides the track, until a PR takes over.
 const seen=new Set();
 for(const run of state.runs){
  if(run.issueTask!=='implement')continue;
  const repo=run.scope?.[0]||'',urls=(run.issueUrls||[]).filter(u=>!seen.has(u));urls.forEach(u=>seen.add(u));
  const halted=launchHalted(run),saved=Boolean(run.status!=='running'&&run.savedWork);
  if(run.abandonedAt||run.status!=='running'&&!saved&&!halted)continue;
  if(p?!runInProject(run,p):!projectByRepo(repo))continue;
  for(const url of urls)if(!issuePR(url,repo)){
   const motion=!saved&&!halted;
   out.push({pr:{id:`issue:${url}`,repo,number:Number(url.split('/').pop())||0},run,url,motion,running:motion,saved,halted});
  }
 }
 targets.set(key,out);
 return out;
}
function liveList(p,all){
 return orderLive(liveTargets(p,all).map(liveEntry));
}
function liveEntry({pr,run,local,localLive,motion,running,landing,closed,at,url,saved,halted}){
 if(url)return issueLiveEntry(run,url,pr.repo,saved,halted);
 let frame;
 if(landing)frame={...liveFrame(pr,run,null,local),status:'landed'};
 else if(closed)frame=liveFrame(pr,null,null,local);
 else if(motion){
  frame=liveFrame(pr,run,localLive?local:null,local);
  if(!running)withStep(rowStatus(frame,pr),liveStep(pr));
 }else frame=withStep(rowStatus(idleFrame(pr,local),pr),liveStep(pr));
 const e={pr,run,local:localLive?local:null,frame,motion,running,landing,closed,at:landing||closed?at:frame.at};
 // A watched PR's station is where its pushed head is on GitHub, until another agent's fresh local work starts a new round.
 if(e.pr.watch&&e.pr.state==='OPEN'){const w=watchReport(e.pr),l=e.local,gh=l?liveFrame(e.pr,null,null,l):e.frame;
  const parts=l?[l.ahead>0&&plural(l.ahead,'local commit'),l.dirty>0&&plural(l.dirty,'changed file')].filter(Boolean).join(' and '):'';
  e.frame={...gh,status:w.label,caption:(t=>t?t.replace(/^./,c=>c.toUpperCase())+'.':'')([w.short.replace(/\.$/,''),parts&&`${parts} not pushed`].filter(Boolean).join(' · ')),captionHtml:null,detail:"",step:null,note:'watching',idleFor:null,localWork:parts&&Date.now()-Date.parse(l.lastActivityAt)<LIVE_FRESH?parts:''};
  // The round starts from the pushed head, so the stations after Repair have not run on it yet and show nothing from before.
  if(e.frame.localWork){const at=l.dirty>0?JS.change:JS.commit,keep=o=>Object.fromEntries(Object.entries(o||{}).filter(([k])=>Number(k)<at));
   e.frame={...e.frame,station:at,loop:null,tone:'amethyst',status:at===JS.change?'repairing locally':'committed locally',round:e.pr.headRefOid,
    caption:`New round from ${e.pr.headRefOid.slice(0,7)} · ${parts} not pushed.`,subs:{...keep(e.frame.subs),...(at===JS.commit&&{[JS.change]:'repaired'}),[at]:at===JS.change?'repairing':'not pushed'},subTones:keep(e.frame.subTones),
    stationTitles:keep(e.frame.stationTitles),islands:keep(e.frame.islands)};}}
 // The chip says what the PR's latest round box on the timeline says.
 if(e.pr.state==='OPEN'&&!e.pr.issue){const box=roundBox(e.pr);if(box)e.frame={...e.frame,roundBox:box};}
 return e;
}
function livePRFrame(pr){
 const scope=projectOf(pr),cache=renderReads.livePRTargets||=new Map();
 if(!cache.has(scope))cache.set(scope,new Map(liveTargets(scope,true).map(entry=>[entry.pr.id,entry])));
 const target=cache.get(scope).get(pr.id);
 return target&&liveEntry(target).frame;
}
const ownWordsRepo=repo=>(projectByRepo(repo)?.policy||[]).some(x=>x.id==='ai-own-description');
// What a running launch is doing, one plain line per stage. The agent's own narration stays in the run log: it repeats
// repository wording (such as GitHub's triage labels) that reads as Warp Speed's state.
const ISSUE_SAY={prepare:n=>`Preparing the checkout for #${n}`,review:n=>`Rechecking #${n} before coding`,repair:n=>`Implementing #${n}`,checks:n=>`Testing #${n} locally`,delivery:n=>`Opening the PR for #${n}`,result:n=>`Wrapping up #${n}`};
const ISSUE_STAGE={prepare:[JS.issue,'preparing'],review:[JS.issue,'reading the issue'],repair:[JS.change,'implementing'],checks:[JS.local,'testing locally'],delivery:[JS.push,'opening the PR'],result:[JS.push,'wrapping up']};
// A launch that stopped before it saved or published anything, such as one cut off by the 60-minute limit.
const launchHalted=r=>r.issueTask==='implement'&&['failed','stopped','interrupted'].includes(r.status)&&!r.savedWork&&!r.abandonedAt;
function issueLiveEntry(run,url,repo,saved,halted){
 const number=Number(url.split('/').pop())||0;
 const known=[run,...state.runs].flatMap(r=>r.issueShortlist?.issues||[]).find(i=>i.url===url);
 const title=known?.title||`Issue #${number}`;
 // A stopped launch stays where it was working, not at the result line its stop added.
 const stage=(halted?[...(run.progress||[])].reverse().find(x=>x.stage&&x.stage!=='result')?.stage:run.progress?.at(-1)?.stage)||(run.agentStartedAt?'review':'prepare');
 const [station,verb]=saved?[JS.local,'saved locally']:ISSUE_STAGE[stage]||ISSUE_STAGE.review;
 const why=run.timedOut==='max'?'Stopped after 4 hours':run.timedOut||/timed out|was silent for/i.test(run.error||'')?'Stopped after an hour of silence':run.status==='stopped'?'Stopped':'Stopped on an error';
 const caption=saved?(ownWordsRepo(repo)?'Saved locally. Needs your PR description.':'Saved locally. Ready to publish.'):halted?`${why} while ${verb} #${number}. Resume picks up where it stopped.`:(ISSUE_SAY[stage]||ISSUE_SAY.review)(number);
 const before=`Started from the research brief for #${number}. Triage, the brief and your go-ahead are in the Research tab.`;
 const frame={num:`#${number}`,epic:null,title,marks:[],note:saved?'saved locally':'',layers:0,at:run.finishedAt||run.lastActivityAt||run.startedAt,diff:null,sizes:null,
  subs:{[JS.issue]:`#${number} brief`,...(saved&&{[JS.local]:'saved'})},subTones:{},stationTitles:{[JS.issue]:before},islands:null,draft:false,station,loop:null,status:halted?`stopped · ${verb}`:verb,tone:saved?'topaz':halted?'ruby':'amethyst',
  caption,detail:saved?'':halted?`Stopped ${relative(run.finishedAt||run.lastActivityAt)}`:`Started ${relative(run.startedAt)}`,fresh:!saved&&!halted,...(halted&&{marks:['bad'],note:'stopped'})};
 const pr={id:`issue:${url}`,number,title,repo,url,state:'OPEN',issue:true,statusCheckRollup:[],headRefOid:''};
 return {pr,run,local:null,frame,motion:!saved&&!halted,running:!saved&&!halted,issue:true,saved:Boolean(saved),halted,at:frame.at};
}
/* The one next step the Live caption offers: a comment for a maintainer, a Repair retry the last run asked for, or a note
   that the PR waits on a fix elsewhere. */
function liveStep(pr){
 if(pr.watch)return null;
 const ask=maintainerAsk(pr);
 if(ask)return {kind:'comment',title:ask.close?`${ask.title}. ${nextAction(pr).detail}`:ask.title,label:ask.close?'Close with comment':ask.label||'Add comment',...(ask.head&&{head:ask.head})};
 const n=shepherdNext(pr,nextAction(pr));
 if(n.action==='repair'&&(n.fromRun||n.owner==='You'))return {kind:'repair',title:n.detail,label:n.fromRun?'Retry Repair':'Repair',...(n.rabbitAsk&&{head:'has no CodeRabbit review on this head'})};
 if(n.action==='request-review')return {kind:'review',title:n.detail,label:pr.maintainer?'Request review':'Ask for review'};
 if(n.action==='rerun-gate')return {kind:'rerun',title:`${n.detail} Repair reruns its failed jobs without spending a repair round.`,label:'Repair'};
 if(!n.fromRun)return null;
 if(n.owner==='Upstream'||n.owner==='Maintainer')return {kind:'note',title:`${n.label}. ${n.detail}`};
 return null;
}
/* An open PR with no run and no recent local work: its real GitHub stage, marked idle. Nothing here implies activity. */
function idleFrame(pr,local){
 const last=runsForPR(pr).find(r=>r.kind==='command'&&prWork(r)&&!r.issueTask&&r.status!=='running');
 const f=liveFrame(pr,null,null,local),since=idleSince(pr,local,last),span=hostedRunning(pr)?'':idleSpan(since);
 // A run's block is history once a newer readiness read decides the step, unless it is an access problem only the user can fix.
 const ended=Date.parse(last?.finishedAt||last?.lastActivityAt||0),nudged=state.monitor?.prs?.[pr.id];
 // Shepherd reading the PR again after the run and finding it waits on someone else also decides the step.
 const ready=currentReadiness(pr),superseded=ready&&nextAction(pr).fromReadiness&&Date.parse(ready.at)>ended||nudged?.state==='waiting'&&Date.parse(nudged.checkedAt||nudged.seenAt||0)>ended;
 const block=runBlock(last),shownBlock=block&&(block.access||!superseded)?block:null;
 if(shownBlock){const saved=local?.ahead>0?` · ${plural(local.ahead,'commit')} saved locally, not pushed`:'';return {...f,station:local?.ahead>0?JS.change:f.station,loop:local?.ahead>0?f.station:f.loop,at:since,idle:true,idleFor:span,fresh:false,status:block.access?'blocked · GitHub access':'blocked',tone:'ruby',caption:`${block.access?'Blocked on GitHub access':`Blocked · next: ${nextAction(pr).label}`}${saved}.`,captionHtml:null,detail:`Last ${ACTIONS[runAction(last)]?.label||'Warp Speed'} run ${relative(last.finishedAt||last.lastActivityAt)} stopped before pushing. ${block.access?'Fix GitHub access, then Retry Repair.':'Nothing was pushed.'}${runReason(last,pr)}`,marks:['bad'],note:block.access?'access':'blocked'};}
 // Waiting on another PR is not idling: its frame keeps its own headline and detail.
 if(f.waiting)return {...f,at:since,idle:false,idleFor:'',fresh:false};
 return {...f,at:since,idle:!hostedRunning(pr),idleFor:span,fresh:false,caption:span?`Idle for ${span}. ${f.caption}`:f.caption,captionHtml:f.captionHtml&&span?`Idle for ${span}. ${f.captionHtml}`:f.captionHtml,detail:''};
}
/* A PR at rest reads the same in Live as in its PR row: the row's next step, then its failing check count. Only a
   GitHub access block keeps its own words, since no next step can run until it is fixed. */
function statusLine(pr){
 // A failed review gate (the Advisor) is findings, which the next step names, not a failing check.
 const ci=prSignals(pr).ci,failed=ci.failed-(ci.gates?.failed||0);
 if(ci.reviewApprovalRequired&&!ci.failed&&!ci.pending)return 'Waiting for code-owner approval';
 if(pr.watch&&pr.state==='OPEN')return failed?`${plural(failed,'check')} failing`:ci.gates?.failed?gateCaption(pr):watchReport(pr).label;
 return [nextAction(pr).label,failed&&`${plural(failed,'check')} failing`].filter(Boolean).join(' · ');
}
function rowStatus(frame,pr){
 if(!/GitHub access/.test(frame.status||''))frame.status=statusLine(pr);
 // The chip says how many E2E runs are still going; the ticket has room for how many of this head's runs passed.
 const ev=pr.evidence?.head===pr.headRefOid?pr.evidence:null,runs=(ev?.dispatched||[]).filter(w=>!w.earlier);
 // One run counts its tests the way the server counted them, so the ticket, the lanes and the station agree.
 const tests=runs.length===1&&runs[0].jobs?.tests?.total>1?runs[0].jobs.tests:null;
 if(frame.status==='E2E running'&&runs.length)frame.ticketStatus=tests?`${tests.passed||0}/${tests.total} E2E tests passed`:`${runs.filter(w=>w.status==='completed'&&w.conclusion==='success').length}/${runs.length} E2E passed`;
 return frame;
}
// The next-step note under the caption already carries this sentence, so the caption keeps only the rest.
function withStep(frame,step){
 if(step?.title&&frame.caption?.includes(step.title)&&frame.caption.trim()!==step.title)frame.caption=frame.caption.replace(step.title,'').replace(/\s+$/,'');
 frame.step=step;return frame;
}
/* Live captions are short stage phrases: known commands in the current stage map to a phrase, anything else (agent prose,
   raw output) falls back to the stage sentence. The full log stays in Live output. */
const STAGE_SENTENCE={prepare:'Preparing the checkout and project guidance',review:'Reviewing the change',repair:'Repairing the change',checks:'Running the project’s checks locally',delivery:'Preparing the handoff',result:'Wrapping up the report'};
const COMMAND_PHRASES=[
 [/gh auth status|gh pr list|gh search/,'Looking up related PRs and issues'],
 [/gh issue list/,'Looking up open issues'],
 [/gh run list/,'Checking recent CI runs'],
 [/\/compare\//,'Comparing against the base branch'],
 [/\/pulls\/\d+\/files|gh pr diff[^|]*--name-only/,'Reading the changed files'],
 [/gh pr diff|git diff/,'Reviewing the diff'],
 [/--log-failed|\/actions\/jobs\/\d+\/logs|\/annotations|gh run view/,'Reading the failing CI logs'],
 [/gh pr checks|check-runs|check-suites|statusCheckRollup|\/commits\/\S+\/status|\/actions\/(runs|jobs)/,'checks'],
 [/\/(reviews|comments)\b|reviewThreads|gh pr view[^|]*comments/,'Reading review comments'],
 [/gh issue view|\/issues\/\d+/,'Reading the linked issue'],
 [/gh pr view|\/pulls\/\d+/,'Reading the PR description'],
 [/\b(npm|pnpm|yarn)( run)? test\b|vitest|jest\b|pytest|go test|cargo test|node --test/,'Running tests'],
 [/\b(npm|pnpm|yarn) run (lint|build|typecheck|check)|\btsc\b|eslint|prettier/,'Running lint and build checks'],
 [/git push|gh pr (create|edit|comment|ready)/,'Publishing to GitHub'],
 [/git (commit|add)\b/,'Committing the change'],
 [/git (fetch|pull|checkout|switch|worktree|rebase|merge)\b/,'Syncing the branch'],
 [/git (log|show|blame)\b/,'Reading the history'],
 [/SKILL\.md|AGENTS\.md|CONTRIBUTING|\.cursor\/rules/,'Reading the project guidance'],
 [/\/contents\/|\b(rg|grep|sed|cat|head|tail|nl|awk|find|ls|wc)\b/,'Reading the code'],
 [/apply_patch|\bpatch\b|tee |cat\s*>/,'Editing files'],
];
const COMMAND_START=/^(\$\s*)?(\/bin\/\w*sh\b|(sudo\s+)?(gh|git|rg|grep|sed|cat|npm|npx|pnpm|yarn|node|python3?|pytest|jq|ls|find|head|tail|curl|make|cargo|go|awk|nl|wc|cd|bash|zsh|sh|apply_patch)\s)/;
function humanCommand(line,pr){
 const cmd=line.replace(/^\$\s*/,'').replace(/^\/bin\/\w*sh\s+-l?c\s+/,'').replace(/^["']/,'').replace(/\bgit\s+(-[Cc]\s+\S+\s+)+/g,'git ');
 const hit=COMMAND_PHRASES.find(([re])=>re.test(cmd))?.[1];
 if(hit!=='checks')return hit||'';
 const c=pr?prSignals(pr).ci:{};
 return c.total?`Reading GitHub CI results (${c.passed} of ${c.total} passed)`:'Reading GitHub CI results';
}
function humanStep(text,pr){
 const lines=String(text||'').replace(/\[WARPSPEED_[A-Z]+:[^\]]*\]/g,'').split('\n').map(l=>l.trim()).filter(Boolean);
 if(!lines.length)return '';
 return COMMAND_START.test(lines[0])?humanCommand(lines[0],pr):'';
}
/* Diffstat for the moving box: the worktree's changes not yet on the pushed head, or the PR's own total when no worktree is
   visible (labelled so it is never mistaken for the agent's in-progress edit). */
function liveDiff(pr,worktree,{repairing,repaired}){
 const d=worktree?.diff,unpushed=d&&(d.additions||d.deletions);
 if(unpushed&&(repairing||repaired))return {additions:d.additions,deletions:d.deletions,label:d.files?plural(d.files,'file'):''};
 return prTotalDiff(pr);
}
const prTotalDiff=pr=>pr.additions||pr.deletions?{additions:pr.additions||0,deletions:pr.deletions||0,label:'PR total'}:null;
/* A frame places the PR on a station. loop is the station whose problem sent the work back to Repair (the repair lap);
   subs replace station captions with facts from this PR. */
/* The run's verified fix exists only locally: it reported outcome local and the PR head did not move. A worktree on the
   pushed head with no edits has nothing unpushed, whatever the report says. */
function keptLocal(run,pr,worktree){
 if(!run||run.status!=='completed'||run.prNext?.[pr.number]?.outcome!=='local')return false;
 if(worktree&&worktree.ahead===0&&!worktree.dirty)return false;
 const r=(run.prResults||[]).find(x=>x.prId===pr.id);
 return !(r?.pushed>0)&&(!r?.headAfter||r.headAfter===pr.headRefOid);
}
/* The local pre-flight, in the same groups CI uses, so a check that would fail on GitHub can be caught first. One
   command can cover several groups: validate:pr runs the pre-commit hooks, the build and the type checks. */
const LOCAL_CHECKS=[
 ['l-static','Static checks','scan',/\bvalidate:pr\b|\bprek\b|pre-commit|\b(?:npm|pnpm|yarn)(?: run)? (?:lint|typecheck|format|check)\b|\btsc\b|eslint|oxlint|oxfmt|prettier|\bruff\b|\bmypy\b|shellcheck|hadolint|go vet|cargo (?:clippy|fmt)/],
 ['l-build','Build','zap',/\bvalidate:pr\b|\b(?:npm|pnpm|yarn)(?: run)? build\b|build:cli|cargo build|go build/],
 ['l-tests','Tests','check',/\b(?:npm|pnpm|yarn)(?: run)? test(?!:e2e|:live)\b|vitest|\bjest\b|pytest|go test|cargo test|node --test/],
 ['l-budgets','Budgets and policy','file',/growth-guardrails|test-size:check|e2e:assertions:check|e2e-phases:check|commitlint|installer-hash/],
 ['l-e2e','E2E and images','layers',/test:e2e(?![\w-]*:check)|test:live|\be2e:(?!assertions)|docker (?:buildx )?build\b|podman build/],
 ['l-docs','Docs','book',/docs:(?:strict|validate|build)|markdownlint|mkdocs|sphinx-build/],
 ['l-review','Local AI review','sparkles',/review:local|coderabbit (?:review|--)/],
 // git commit and git push run the repository's commit and pre-push hooks; a hook failure stops them.
 ['l-commit','Commit hooks','shield',/^git\b(?:\s+-[cC]\s+\S+)*\s+commit\b/],
 ['l-push','Pre-push hooks','shield',/^git\b(?:\s+-[cC]\s+\S+)*\s+push\b/],
];
const HOOK_LANES=new Set(['l-commit','l-push']),NO_VERIFY=/\s(?:--no-verify|-n)(?:\s|$)/;
// Segments that only read files or talk to git or GitHub, so a file name such as .pre-commit-config.yaml is not a run.
const READ_ONLY=/^(?:cat|rg|grep|sed|awk|git|gh|ls|head|tail|nl|find|wc|jq|echo|printf|cd|test|diff|ps|command|which|ln|mkdir|mv|cp|rm|sleep|\[)\b/;
// What runs before the command itself: variable assignments such as TMPDIR=… and wrappers such as env, so
// `TMPDIR=x git commit` is still a commit.
const LEAD=/^(?:(?:env|exec|command|time|nice)\s+|[A-Za-z_]\w*=\S*\s+)+/;
const HOOKED=/^git\b(?:\s+-[cC]\s+\S+)*\s+(?:commit|push)\b/;
const localSegments=cmd=>{const inner=/^\/bin\/\w+ -lc (['"])([\s\S]*)\1$/.exec(cmd)?.[2]??cmd.replace(/^(?:\/bin\/\w+ -lc|\$)\s*['"]?/,'');
 const segs=inner.replace(/\\"/g,'"').replace(/'[^']*'|"[^"]*"/g,'Q').replace(/\S+\.(?:test|spec)\.\w+/g,'').split(/&&|\|\||;|\||\n/).map(s=>s.trim().replace(LEAD,'')).filter(s=>s&&(!READ_ONLY.test(s)||HOOKED.test(s)));
 // A quoted -c value (user.name with a space, shell-escaped quotes) can leave quotes unbalanced and hide the verb above,
 // so a git commit or push is also read from the raw text, keeping its --no-verify.
 const raw=inner.split(/&&|\|\||;|\||\n/).map(s=>s.trim().replace(LEAD,'')).flatMap(s=>{const m=/^git\s+-[cC]\s[^\n]*?\s(commit|push)\b(.*)$/.exec(s);return m?[`git ${m[1]}${/--no-verify/.test(m[2])?' --no-verify':m[1]==='commit'&&NO_VERIFY.test(m[2])?' -n':''}`]:[];});
 return raw.length&&!segs.some(s=>HOOKED.test(s))?[...segs,...raw]:segs;};
const localKinds=cmd=>{const segs=localSegments(cmd);return LOCAL_CHECKS.filter(([,,,re])=>segs.some(s=>re.test(s)));};
// A commit or push with --no-verify bypassed its hooks: it ran, but the hooks did not.
const skippedHooks=cmd=>localSegments(cmd).some(s=>HOOKED.test(s)&&(/--no-verify/.test(s)||/\scommit\b/.test(s)&&NO_VERIFY.test(s)));
/* Check commands in a run's log for this PR, in order. A command starts with its shell line; long output arrives in more
   entries, and the exit code is at the end of the last one. block numbers each stretch of one stage. */
function checkCommands(run,pr){
 const logs=run&&prRunActivity(run,pr)?.logs||[],out=[];let cur=null,block=0,prev=null;
 for(const l of logs){
  if(l.stage!==prev){block++;prev=l.stage;}
  if(!isCommandEntry(run,l))continue;
  const t=String(l.text||''),exit=/Exit: (\d+)\s*$/.exec(t)?.[1];
  if(/^(?:\/bin\/\w+ -lc |\$ )/.test(t)){const cmd=t.split('\n')[0].trim();cur=localKinds(cmd).length?{cmd,exit:null,stage:l.stage,block}:null;if(cur)out.push(cur);}
  if(cur&&exit!=null&&cur.exit==null){cur.exit=exit;cur=null;}
 }
 return out;
}
/* Local checks are the check commands the agent ran in its latest Checks pass that ran any, counted by exit code. They
   are commands, not individual test cases; a command counts once it finishes. current: that pass is the one in
   progress now. */
function localChecks(run,pr){
 const done=checkCommands(run,pr).filter(c=>c.stage==='checks'&&c.exit!=null);if(!done.length)return {total:0,failed:0,current:false};
 const block=done.at(-1).block,mine=done.filter(c=>c.block===block),logs=prRunActivity(run,pr).logs;
 return {total:mine.length,failed:mine.filter(c=>c.exit!=='0').length,current:logs.at(-1)?.stage==='checks'&&run.status==='running'};
}
/* The newest run on this PR that ran any local check, so a later read-only status run does not hide the repair's checks. */
const localRecordCache=new WeakMap();
function localRecord(pr){
 for(const r of state.runs){
  if(r.kind!=='command'||r.issueTask||!runCoversPR(r,pr))continue;
  let m=localRecordCache.get(r);if(!m||m.at!==r.lastActivityAt){m={at:r.lastActivityAt,prs:new Map()};localRecordCache.set(r,m);}
  if(!m.prs.has(pr.id))m.prs.set(pr.id,checkCommands(r,pr));
  if(m.prs.get(pr.id).length)return {run:r,cmds:m.prs.get(pr.id)};
 }
 return null;
}
/* CI sub-stations: the PR's own checks grouped the way the readiness table groups them. */
const CI_SHORT={governance:'Governance',automation:'Automation',docs:'Docs',security:'Security',images:'Images',e2e:'E2E',static:'Static checks',build:'Build',ci:'Tests'};
const CI_ICON={governance:'file',automation:'cycle',docs:'book',security:'shield',images:'layers',e2e:'rocket',static:'scan',build:'zap',ci:'check'};
/* Each category's timeline runs from the first check that started to the last one that finished (now while any runs).
   ticks and fticks are where on it each pass and failure landed, end is where the category finished, all as 0 to 1. */
const clockMins=ms=>ms<6e4?'<1m':`${Math.round(ms/6e4)}m`;
/* Container image workflows are their own station. E2E workflows that run on the head are hosted checks, so they stay
   with CI; the E2E station is for the runs selected and dispatched for the PR. */
const IMAGE_CATS=['images'],IMAGE_ROWS=IMAGE_CATS.map(id=>`checks:${id}`);
function checkTimes(pr,now){
 const own=ownChecks(pr).map(c=>({c,s:checkState(c),a:Date.parse(c.startedAt||c.createdAt||''),b:Date.parse(c.completedAt||'')}));
 const ran=own.filter(x=>x.s!=='skipped'),busy=x=>['running','pending'].includes(x.s);
 const t0=Math.min(...ran.map(x=>x.a).filter(Number.isFinite)),t1=ran.some(busy)?now:Math.max(...ran.map(x=>x.b).filter(Number.isFinite));
 return {own,at:t=>Number.isFinite(t)&&Number.isFinite(t0)&&t1>t0?Math.min(1,Math.max(0,(t-t0)/(t1-t0))):1};
}
function checkLane(id,name,label,list,at,now,icon){
 if(!list.length)return null;
 const n=s=>list.filter(x=>x.s===s).length,failed=n('failed')+n('blocked'),running=n('running')+n('pending'),skipped=n('skipped'),passed=n('passed');
 const mine=list.filter(x=>x.s!=='skipped'),ticks=mine.filter(x=>x.s==='passed').map(x=>at(x.b)),fticks=mine.filter(x=>['failed','blocked'].includes(x.s)).map(x=>at(x.b));
 const end=running?1:mine.length?Math.max(0,...ticks,...fticks):0;
 const a=Math.min(...mine.map(x=>x.a).filter(Number.isFinite)),b=running?now:Math.max(...mine.map(x=>x.b).filter(Number.isFinite));
 return {id,name,label,...(icon?{icon}:{}),passed,failed,running,skipped,ran:list.length-skipped,state:failed?'fail':running?'run':passed?'pass':'skip',
  ticks:ticks.sort((x,y)=>x-y),fticks,end,mins:Number.isFinite(a)&&Number.isFinite(b)&&b>=a?clockMins(b-a):''};
}
function ciIsland(pr,now=Date.now(),skip=IMAGE_CATS){
 const {own,at}=checkTimes(pr,now);
 return CHECK_CATEGORIES.filter(([id])=>!skip.includes(id)).map(([id,name])=>checkLane(id,name,CI_SHORT[id],own.filter(x=>category(x.c)[0]===id),at,now)).filter(Boolean);
}
/* Hosted CI as the repository runs it: one lane per workflow family (the name before " / "), with the largest family
   on the station opened into one lane per job, and matrix shards such as "tests (1)" to "tests (12)" kept as one lane.
   Jobs an earlier run had that this head has not reported yet show as waiting, and workflows waiting for maintainer
   approval show as such, so the lanes do not come and go while CI starts. */
const familyOf=w=>String(w||'').split(' / ')[0].trim()||'Statuses';
const jobKey=(w,n)=>`${w||''}\u0000${n||''}`;
const shardOf=n=>/^(.+?)\s*\((\d+)\)$/.exec(n)?.[1]||null;
// Long job names keep their trailing qualifier, such as "(arm64)" or "on rootless Podman", which tells siblings apart.
const jobLabel=n=>{const s=String(n).replace(/\$\{\{[^}]*\}\}/g,'').replace(/\(\s*\)/g,'').replace(/\s+/g,' ').trim()||String(n);if(s.length<=26)return s;
 const tail=/(?:\([^()]+\)|\bon [\w ]+)$/.exec(s)?.[0]||'';return tail&&tail.length<20?`${s.slice(0,Math.max(12,25-tail.length)).trimEnd()}… ${tail}`:s;};
/* Jobs of one workflow often share a long opening ("PR build and direct managed startup (Hermes)", "(OpenClaw)"), so a
   long name keeps its first words, the last word it shares with its closest sibling, which often names the job, and
   the words that differ ("PR build… startup (Hermes)"). A name that is all shared opening keeps its last two words. */
function siblingLabels(names){
 const words=names.map(n=>jobLabel(n).length<=26?null:String(n).replace(/\$\{\{[^}]*\}\}/g,'').replace(/\(\s*\)/g,'').trim().split(/\s+/));
 const shared=(a,b)=>{let k=0;while(k<a.length&&k<b.length&&a[k]===b[k])k++;return k;};
 return new Map(names.map((n,i)=>{const w=words[i];if(!w)return [n,jobLabel(n)];
  const k=Math.max(0,...words.map((o,j)=>o&&j!==i?shared(w,o):0)),all=k>=w.length,tail=(all?w.slice(-2):[w[k-1],...w.slice(k)]).join(' ');
  const pick=[2,1].map(h=>k>h+(all?1:0)?`${w.slice(0,h).join(' ')}… ${tail}`:'').find(l=>l&&l.length<=34);
  return [n,pick||jobLabel(n)];}));
}
function hostedJobs(pr,now){
 // A project's own E2E checks are the E2E station's lanes, not CI's or Images'.
 const {own:all,at}=checkTimes(pr,now),own=all.filter(x=>!x.c.e2e),ev=pr.evidence?.head===pr.headRefOid?pr.evidence:null,keyOf=x=>jobKey(x.c.workflowName,x.c.name||x.c.context);
 // A matrix job that did not expand on the earlier run ("tests") is the shards this head runs ("tests (1)" and on).
 const seen=new Set([...all.map(keyOf),...all.filter(x=>shardOf(x.c.name||'')).map(x=>jobKey(x.c.workflowName,shardOf(x.c.name)))]),busy=own.some(x=>['running','pending'].includes(x.s));
 const gated=new Set((ev?.workflows||[]).filter(w=>w.conclusion==='action_required').map(w=>w.name));
 const earlier=pr.ciShape?.head&&pr.ciShape.head!==pr.headRefOid?pr.ciShape.jobs:[],order=[],ghosts=[];
 for(const [w,n] of [...(ev?.expected||[]),...earlier]){const k=jobKey(w,n);order.push(k);if(seen.has(k))continue;seen.add(k);
  ghosts.push({c:{workflowName:w,name:n},s:gated.has(w)?'approval':busy?'pending':'skipped',ghost:true,a:NaN,b:NaN});}
 for(const w of gated)if(![...seen].some(k=>k.startsWith(`${w}\u0000`)))ghosts.push({c:{workflowName:w,name:w},s:'approval',ghost:true,whole:true,a:NaN,b:NaN});
 const by=k=>{const i=order.indexOf(k);return i<0?order.length:i},t=x=>Number.isFinite(x.a)?x.a:Infinity;
 return {at,list:[...own.sort((x,y)=>by(keyOf(x))-by(keyOf(y))||t(x)-t(y)),...ghosts]};
}
const JOB_WORD={passed:['pass','passed'],failed:['fail','failed'],blocked:['fail','failed'],running:['run','running'],pending:['run','queued'],skipped:['skip','skipped']};
function jobLane(x,at,now){
 const n=x.c.name||x.c.context||'check',[state,word]=x.s==='approval'?['warn','needs approval']:x.ghost?(x.s==='pending'?['run','waiting']:['skip','not run']):JOB_WORD[x.s]||['run','pending'];
 const b=state==='run'?now:x.b,mins=Number.isFinite(x.a)&&Number.isFinite(b)&&b>=x.a?clockMins(b-x.a):'';
 const why=x.s==='approval'?'Waiting for a maintainer to approve the workflow run on this head.':x.ghost?(x.s==='pending'?'An earlier run had this job; it has not started on this head yet.':'An earlier run had this job; it did not run on this head.'):'';
 return {...plainLane(`job:${jobKey(x.c.workflowName,n)}`,`${x.c.workflowName?`${x.c.workflowName}: `:''}${n}`,CI_ICON[category(x.c)[0]]||'check',state,word,why),label:jobLabel(x.ghost&&x.whole?familyOf(n):n),
  ticks:state==='pass'?[at(x.b)]:[],fticks:state==='fail'?[at(x.b)]:[],end:state==='skip'?0:state==='run'?1:at(x.b),mins,...(x.ghost&&x.s!=='skipped'?{waiting:true}:{}),members:[checkKey(x.c)]};
}
// Which checks a lane holds, so Explain can list each failing check under its lane.
const checkKey=c=>`${c.workflowName??c.workflow??''}|${c.name||c.context||''}`;
function groupLane(id,name,list,at,now){
 const gated=list.filter(x=>x.s==='approval'),rest=list.filter(x=>x.s!=='approval'),ic=CI_ICON[category(list[0].c)[0]]||'check',members=list.map(x=>checkKey(x.c));
 if(!rest.length)return {...plainLane(id,name,ic,'warn','needs approval',`Waiting for a maintainer to approve: ${[...new Set(gated.map(x=>x.c.workflowName))].join(', ')}.`),members};
 const lane={...checkLane(id,name,jobLabel(name),rest,at,now,ic),members};
 return gated.length?{...lane,where:`${gated.length} need approval`,whereNote:`Waiting for a maintainer to approve: ${[...new Set(gated.map(x=>x.c.workflowName))].join(', ')}.`}:lane;
}
function hostedLanes(pr,images,now=Date.now()){
 const {at,list:all}=hostedJobs(pr,now),fam=new Map(),list=all.filter(x=>hostedStation(x.c)!=='e2e');
 for(const x of list){const f=familyOf(x.c.workflowName||(x.c.context?'':x.c.name));if(!fam.has(f))fam.set(f,[]);fam.get(f).push(x);}
 /* A workflow that is mostly image jobs belongs to Images whole; in any other workflow its image jobs still go to Images and
    the rest to CI, the way the timeline splits them, so a station never misses checks its timeline bar shows. */
 const img=x=>IMAGE_CATS.includes(category(x.c)[0]);
 const mine=[...fam].map(([f,l])=>l.filter(img).length*2>l.length?[f,images?l:[]]:[f,l.filter(x=>img(x)===images)]).filter(([,l])=>l.length);
 const big=mine.reduce((m,e)=>e[1].length>(m?.[1].length||1)?e:m,null);
 return mine.sort((x,y)=>(y===big)-(x===big)).flatMap(([f,l])=>{
  const short=siblingLabels(l.map(x=>x.c.name||x.c.context||''));
  if(l!==big?.[1]||l.every(x=>x.whole))return [groupLane(`wf:${f}`,f,l,at,now)];
  const shards=new Map();for(const x of l){const s=shardOf(x.c.name||'');if(s)shards.set(s,(shards.get(s)||0)+1);}
  const out=[],done=new Set();
  for(const x of l){const s=shardOf(x.c.name||'');
   if(s&&shards.get(s)>2){if(done.has(s))continue;done.add(s);out.push(groupLane(`shards:${f}:${s}`,s,l.filter(y=>shardOf(y.c.name||'')===s),at,now));}
   else out.push(x.whole?groupLane(`wf:${x.c.workflowName}`,familyOf(x.c.workflowName),[x],at,now):{...jobLane(x,at,now),label:short.get(x.c.name||x.c.context||'')});}
  return out;
 });
}
/* Readiness gates that are not CI check categories, as island lanes on the station they belong to. */
const GATE_ICON={merge:'merge','pull-ref':'merge',signatures:'shield',coderabbit:'scan',findings:'message',human:'user',promotion:'zap',dispatch:'rocket',protection:'layers'};
const GATE_STATE={passed:'pass',advisory:'warn',failed:'fail',blocked:'fail',missing:'fail',running:'run',pending:'run',stale:'warn','needs-assessment':'warn',skipped:'skip',excepted:'warn'};
// Mergeability in a stored snapshot can predate GitHub's answer; the synced PR carries the newer one.
// Who approved and who asked for changes, from each person's latest review. Bots do not count, and a repository that
// does not require approval leaves reviewDecision empty, so the reviews themselves decide.
function humanVerdict(pr){
 const people=reviewActivity(pr).filter(r=>!r.bot&&!/\[bot\]$|^coderabbitai$/i.test(r.login)),merged=landed(pr);
 const approvers=people.filter(r=>r.state==='APPROVED').map(r=>r.login),changers=people.filter(r=>r.state==='CHANGES_REQUESTED').map(r=>r.login);
 const state=changers.length&&!merged||pr.reviewDecision==='CHANGES_REQUESTED'?'failed':approvers.length||merged||pr.reviewDecision==='APPROVED'?'passed':null;
 const reason=state==='failed'?`Changes requested by ${changers.join(', ')||'a reviewer'}.`:approvers.length?`Approved by ${approvers.join(', ')}.`:merged?'Merged without a recorded approval.':state==='passed'?'Approved.':null;
 return {state,reason,approvers};
}
// Without a readiness pass on this head (merged PRs, or one not read yet), the Review station still shows what GitHub
// recorded: CodeRabbit's review and the human verdict.
// A PR a maintainer landed another way is closed on GitHub; the recorded credit says how it landed.
const creditNote=pr=>`${pr.acceptance?.reason?String(pr.acceptance.reason).replace(/\.?$/,'.'):'Landed upstream.'} The original PR is closed on GitHub.`;
function reviewFallback(pr,v){
 const rabbit=(pr.reviews||[]).filter(r=>/^coderabbit(?:ai)?(?:\[bot\])?$/i.test(r.author?.login||'')).sort((a,b)=>String(b.submittedAt||'').localeCompare(String(a.submittedAt||'')))[0];
 const asked=requestedReviewers(pr);
 return [...(rabbit?[{id:'coderabbit',name:'CodeRabbit',kind:'review-tool',state:'passed',reason:`Reviewed${rabbit.commit?.oid?` ${rabbit.commit.oid.slice(0,7)}`:''}.`}]:[]),
  {id:'human',name:'Human review',kind:'human',state:v.state||'pending',reason:v.reason||(asked.length?`Requested from ${asked.join(', ')}.`:'No review yet.')}];
}
/* CodeRabbit's open inline threads are its actionable findings, so CodeRabbit shows one lane that counts them; its status
   check alone only says the review finished. Open threads from people or other bots stay at Review, which has no threads
   lane when none are open. Without a thread count from this readiness pass the rows stay as read. */
function rabbitThreads(rows,settleAll=false){
 const f=rows.find(x=>x.id==='findings'),t=f?.tally,n=t?.rabbit??(f?.state==='passed'?0:null);
 if(n==null)return rows;
 const check=rows.find(x=>x.id==='coderabbit'),busy=['running','pending'].includes(check?.state);
 // Threads CodeRabbit itself rates minor or below are advice: they warn rather than fail the station.
 const items=f?.rabbitItems||[],minor=!settleAll&&n&&items.length===n&&items.every(it=>MINOR_SEVERITY.test(String(it.severity||'')));
 // A paused or partial review of this head stays a gate of its own: the open threads do not cover what it never read.
 const coverage=check?.state==='stale'?{reason:check.reason}:null;
 const own={...(check||f),id:'coderabbit',name:'Actionable findings',kind:'review-tool',...(coverage?{coverage}:{}),
  ...(busy?{}:n?{state:coverage?'stale':minor?'advisory':'failed',owner:'You',tally:{open:n},items,reason:minor?`${n} minor CodeRabbit ${n===1?'thread':'threads'} still open on this head. Advice, not a blocker, unless the branch rules require resolved conversations.`:`${n} open CodeRabbit ${n===1?'thread':'threads'} on this head. Resolve each, or push a fix that outdates it.`}
   :check?.state==='failed'||coverage?{}:{state:'passed',owner:null,tally:{open:0},reason:'No open CodeRabbit threads on this head.'})};
 const others=t?.others||0,rest=others?{...f,tally:{open:others},reason:`${others} open inline ${others===1?'thread':'threads'} from people or other bots.`}:null;
 return rows.flatMap(x=>x.id==='coderabbit'?[own]:x.id==='findings'?[...(!check&&n?[own]:[]),...(rest?[rest]:[])]:[x]);
}
function readyRows(pr){
 const r=pr.readiness?.head===pr.headRefOid?pr.readiness:null,merged=landed(pr);
 const known=merged?'passed':{MERGEABLE:'passed',CONFLICTING:'failed'}[pr.mergeable];
 const v=humanVerdict(pr),human=v.state;
 if(!r?.rows)return reviewFallback(pr,v);
 // Readiness is cached per head, but the base and reviews keep moving: a clean head can conflict later, and approval
 // usually arrives after the last readiness pass on that head.
 return rabbitThreads(r?.rows||[],Boolean(pr.readinessFacts?.threadsRequired||projectOf(pr)?.rabbitSettle)).map(x=>x.id==='merge'&&known&&x.state!==known?{...x,state:known,owner:known==='failed'?'You':null,reason:merged?`Merged into ${pr.baseRefName||'the base branch'}.`:known==='passed'?`No conflicts with ${pr.baseRefName||'the base branch'}.`:'Conflicts with the base branch.'}
  :x.id==='human'&&human&&(x.state!==human||v.reason&&x.reason!==v.reason)?{...x,state:human,suggested:[],reason:v.reason}:x);
}
// A gate's chip: the blocker count a failed gate reported, or how many of a workflow group passed, else its state.
function gateWord(x){
 // Mergeability is not a check that runs; it says whether the head still merges into the base, which moves after a push.
 if(['merge','pull-ref'].includes(x.id)&&READY_BAD.includes(x.state))return x.id==='merge'?'conflict with base':'stale pull ref';
 if(x.id==='merge'&&x.state==='passed')return 'no conflicts';
 const t=x.tally,word=(READY_STATE[x.state]||[x.state])[0];if(!t)return word;
 if(t.blocking!=null)return `${t.blocking} blocking`;
 if(t.open!=null)return x.id==='coderabbit'?`${t.open} ${t.open===1?'finding':'findings'}`:`${t.open} open`;
 if(x.id==='promotion'&&t.total)return t.waiting===t.total&&x.state==='pending'?`${t.total} start when ready`:`${t.passed}/${t.total} passed`;
 return word;
}
/* At Review the gate itself is the station, so each job its run created is a lane: whether it ran, and how it ended. */
const JOB_STATE={success:'pass',failure:'fail',timed_out:'fail',cancelled:'fail',startup_failure:'fail',action_required:'fail',skipped:'skip',neutral:'skip',in_progress:'run',queued:'run',pending:'run',waiting:'run',requested:'run'};
/* A specialist job passes when it finishes, even when it reported a blocker; the gate's own job is what fails. So a
   specialist whose title starts with a blocking area's first word, or holds all its words, shows the finding, not the
   job's exit: operability-recovery is "Operability and recovery", verification-mistake-proofing "Verification evidence". */
const blockedBy=(name,areas)=>{const words=String(name).toLowerCase().replace(/^specialist\s*\/\s*/,'').split(/[^a-z0-9]+/).filter(Boolean);
 return (areas||[]).some(a=>{const parts=String(a).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);return parts.length>0&&(parts[0]===words[0]||parts.every(w=>words.includes(w)));});};
const SPECIALIST=/^Specialist\b/i,VERDICT=/blocker/i;
const specialistOf=(run,name)=>{const o=run.specialists?.outputs||{},k=Object.keys(o).find(i=>blockedBy(name,[i]));return k?o[k]:null;};
// The newest E2E dispatched for this head, so an E2E a specialist asked for but could not select shows whether it ran anyway.
function headE2e(pr){
 const r=(pr?.evidence&&pr.evidence.head===pr.headRefOid?pr.evidence.dispatched||[]:[]).find(d=>!d.earlier&&/e2e/i.test(`${d.workflow} ${d.name}`));
 const word=!r?'not run':r.status!=='completed'?'running':r.conclusion==='success'?'passed':r.conclusion==='failure'||!r.conclusion?'failed':String(r.conclusion).replaceAll('_',' ');
 return {tone:!r?'dim':r.status!=='completed'?'run':r.conclusion==='success'?'pass':'fail',word,text:`E2E on this head ${word}`};
}
const clip=(s,n)=>s.length>n?`${s.slice(0,n-1)}…`:s;
/* A specialist has three outputs: blocking findings in the code, E2E it recommends the Advisor select, and E2E it asked for
   that no selector covers. Each sits in its own slot, in the same order on every lane, so they read down like columns.
   Findings make the lane red; an unresolved E2E ask is not a code problem, so it is amber. */
const SLOT_ICON={find:'scan',rec:'rocket',ask:'alert'};
/* The slots sit under each lane's name from the moment the lanes open. Each slot names what it counts, because a
   legend floating over the lanes lands on whichever lane sits above the first one with slots. */
const slot=(k,tone,text,full,run=null)=>({k,tone,text,full,run});
const findSlot=n=>slot('find',n?'fail':'pass',n==null?'findings':plural(n,'finding'),n==null?'has findings':plural(n,'finding'));
const recSlot=ids=>ids.length?slot('rec','info',`extra E2E: ${clip(ids.join(', '),22)}`,`recommends ${ids.join(', ')}`):slot('rec','dim','no extra E2E','recommends no E2E');
const askSlot=(jobs,e2e,n=jobs.length)=>n?slot('ask','warn',jobs.length?`blocked: ${clip(jobs.join(', '),22)}`:`${n} blocked E2E`,`${jobs.length?`asked for ${jobs.join(', ')}`:plural(n,'E2E ask')}, which it cannot select`,{tone:e2e.tone,text:e2e.word,full:e2e.text}):slot('ask','dim','no blocked E2E','nothing unresolved');
const slotsSaid=l=>l.map(x=>[x.full,x.run?.full].filter(Boolean).join(', ')).join('; ');
function specialistSays(o,e2e){
 const n=o.findings.length,jobs=[...new Set(o.unresolved.map(u=>u.job||/`([^`]+)`/.exec(u.text)?.[1]||/\b([a-z0-9]+(?:-[a-z0-9]+){2,})\b/.exec(u.text||'')?.[1]).filter(Boolean))];
 const slots=[findSlot(n),recSlot(o.recommended),askSlot(jobs,e2e,o.unresolved.length)];
 return {state:n?'fail':o.unresolved.length?'warn':'pass',word:n?plural(n,'blocking finding'):o.unresolved.length?'E2E ask unresolved':'clear',slots};
}
/* At Review the Advisor is the station and each specialist that judged the head is a lane, saying what it found. Setup and
   bookkeeping jobs fold into one lane, shown only when one broke or nothing else has started; the verdict comes last and
   totals the three slots. */
function gateJobLanes(x,run,pr){
 const who=x.name.replace(/ after CI$/,''),areas=x.tally?.areas||[],asks=run.blockers?.e2e?.areas||[],e2e=headE2e(pr),list=run.jobs.list;
 const mins=j=>{const a=Date.parse(j.startedAt),b=Date.parse(j.completedAt);return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?clockMins(b-a):'';};
 const end={pass:'passed',fail:'failed',skip:'skipped'},outs=[];
 const lanes=list.filter(j=>SPECIALIST.test(j.name)).map((j,k)=>{const name=j.name.replace(/^Specialist\s*\/\s*/i,''),o=j.state==='success'&&specialistOf(run,j.name);
  let state=JOB_STATE[j.state]||'warn',word=state==='run'?(j.state==='in_progress'?'reviewing':'queued'):state==='fail'?'did not finish':end[state]||j.state,slots=null;
  if(o){outs.push(o);({state,word,slots}=specialistSays(o,e2e));}
  else if(j.state==='success'&&blockedBy(j.name,areas)){state='fail';word='blocking finding';slots=[findSlot(null)];}
  else if(j.state==='success'&&blockedBy(j.name,asks)){state='warn';word='E2E ask unresolved';slots=[findSlot(0),askSlot([],e2e,1)];}
  return {...plainLane(`${x.id}:s${k}`,name,'sparkles',state,word,`${who} specialist ${name}: ${slots?slotsSaid(slots):word}.`),slots,mins:state!=='run'?mins(j):''};});
 /* Jobs that start once the verdict is in, such as posting its link on the PR, decide nothing about the head. */
 const ruled=list.find(j=>VERDICT.test(j.name)),after=j=>ruled?.completedAt&&Date.parse(j.startedAt)>=Date.parse(ruled.completedAt);
 const setup=list.filter(j=>!SPECIALIST.test(j.name)&&!VERDICT.test(j.name)&&!after(j)),broke=setup.find(j=>JOB_STATE[j.state]==='fail'),busy=setup.find(j=>JOB_STATE[j.state]==='run');
 if(broke||!lanes.length&&setup.length)lanes.unshift({...plainLane(`${x.id}:setup`,'Setup',broke?'alert':'check',broke?'fail':busy?'run':'pass',broke?'failed':busy?'running':'done',`${who} setup`),note:broke?`${broke.name} ${String(broke.state).replaceAll('_',' ')}`:busy?busy.name:''});
 const v=list.find(j=>VERDICT.test(j.name));
 if(v){const state=JOB_STATE[v.state]||'warn',t=x.tally||{},sum=f=>outs.reduce((n,o)=>n+f(o),0),known=outs.length>0;
  const n=known?sum(o=>o.findings.length):t.blocking||0,asked=known?sum(o=>o.unresolved.length):t.e2e||0,recs=[...new Set(outs.flatMap(o=>o.recommended))];
  const slots=['pass','fail'].includes(state)?[findSlot(n),recSlot(recs),askSlot([],e2e,asked)]:null;
  lanes.push({...plainLane(`${x.id}:verdict`,'Verdict',state==='fail'?'alert':'check',state,state==='pass'?'clear':state==='fail'?'blocked':state==='run'?'judging':end[state]||v.state,`${who} verdict: ${slots?slotsSaid(slots):state}.`),slots,last:true});}
 return lanes;
}
// A gate that runs as its own workflow after CI (Advisor after CI) carries its jobs, so its lane counts them like a check category.
function gateRun(pr,x){
 const linked=pr.evidence?.head===pr.headRefOid?pr.evidence.linked||[]:[];
 return x.kind==='gate'?linked.find(w=>String(w.name||'').startsWith(x.name)&&w.jobs?.total):null;
}
function gateLanes(pr,station,{jobs=true}={}){
 return readyRows(pr).filter(x=>!['checks','dispatch','protection'].includes(x.kind)&&STATION_OF(x)===station&&GATE_STATE[x.state]).flatMap(x=>{const state=x.kind==='authorization'&&x.state==='blocked'?'warn':GATE_STATE[x.state],ok=state==='pass',bad=state==='fail',run=gateRun(pr,x),w=[JS.rabbit,JS.review,JS.queue].includes(station)&&REVIEW_WHERE(x),at=w?{where:w[0],whereNote:w[1]}:{};
  if(x.id==='coderabbit'&&(bad||['advisory','stale'].includes(x.state))&&x.items?.length)return [...x.items.map((it,k)=>findingLane(it,k,x.state==='failed')),
   ...(x.coverage?[{...plainLane('coderabbit:coverage','Review of this head','scan','warn','incomplete',x.coverage.reason||'CodeRabbit has not fully reviewed this head.'),coverage:true,...at}]:[])];
  if(jobs&&run?.jobs.list?.length&&station===JS.review)return gateJobLanes(x,run,pr);
  if(run){const spec=run.specialists?.total?run.specialists:null,j=spec||run.jobs,good=Math.min(j.passed,j.total),fail=Math.min(j.failed||0,j.total-good),a=Date.parse(run.startedAt),b=Date.parse(run.updatedAt),rest=Math.max(0,j.total-good-fail);
   const why=[j.failedNames?.length?`Failed: ${j.failedNames.join(', ')}.`:'',run.blockers?.message||x.reason||''].filter(Boolean).join(' ');
   return {...at,id:x.id,name:x.name,label:x.name.replace(/ after CI$/,''),icon:GATE_ICON[x.id]||'sparkles',state,unit:spec?'specialists':'jobs',reason:spec?`${spec.passed} of ${spec.total} specialists passed (${run.jobs.passed} of ${run.jobs.total} jobs). ${why}`.trim():why,waiting:x.state==='pending',
    passed:good,failed:fail,running:state==='run'?rest:0,skipped:state==='run'?0:rest,ran:good+fail+(state==='run'?rest:0),
    ticks:Array.from({length:good},(_,i)=>(i+1)/Math.max(1,good+fail)),fticks:Array.from({length:fail},(_,i)=>.8+.2*(i+1)/fail),end:1,mins:Number.isFinite(a)&&Number.isFinite(b)&&b>=a?clockMins(b-a):''};}
  return {...at,id:x.id,gate:true,who:x.id==='human'&&ok?humanVerdict(pr).approvers:[],name:x.name,label:x.name.replace(/ after CI$/,''),icon:GATE_ICON[x.id]||(x.kind==='gate'?'sparkles':'check'),state,word:gateWord(x),reason:x.reason,waiting:x.state==='pending',
   passed:ok?1:0,failed:bad?1:0,running:state==='run'?1:0,skipped:state==='skip'?1:0,ran:state==='skip'?0:1,ticks:ok?[1]:[],fticks:bad?[1]:[],end:state==='skip'?0:1,mins:''};});
}
/* One lane per dispatched E2E run, counted in jobs. Runs that started from the default branch say so, because they are
   matched to the head by PR number and time rather than by commit. */
const PHASE_WHERE={runtime:'tests failed','image build':'image build failed',cleanup:'cleanup failed'};
/* Jobs of a workflow named for E2E sit on the E2E station, one lane per workflow, named without its "E2E /" family.
   These start by themselves on every push, unlike the runs dispatched for the PR's risk plan. */
function hostedE2ELanes(pr,now=Date.now()){
 const {at,list}=hostedJobs(pr,now),fam=new Map();
 for(const x of list.filter(x=>hostedStation(x.c)==='e2e')){const w=x.c.workflowName||familyOf(x.c.workflowName);if(!fam.has(w))fam.set(w,[]);fam.get(w).push(x);}
 return [...fam].map(([w,l])=>{const lane=groupLane(`e2e:${w}`,w.replace(/^E2E\s*\/\s*/,'')||w,l,at,now);
  return {...lane,where:lane.where||'on push',whereNote:lane.whereNote||`${w} starts by itself on every push to this PR.`};});
}
function dispatchLanes(pr){
 const members=dispatchMembers(pr),row=(pr.readiness?.rows||[]).find(r=>r.id==='dispatch');
 if(!members.length)return row?[plainLane('dispatch-none','Dispatched E2E','rocket','warn',row.state==='needs-assessment'?'activity unknown':'not run yet',row.reason)]:[];
 // One run alone would only repeat the station, so it opens as one lane per test it runs, failed setup included.
 const only=members.length===1&&members[0].state!=='stale'?members[0]:null,list=only?.list||[],tests=list.some(j=>'test' in j)?list.filter(j=>j.test):list.filter(j=>j.state!=='skipped'&&(j.phase==='runtime'||j.state==='failed'));
 if(tests.length>1)return tests.map((j,k)=>{const state=GATE_STATE[j.state]||'warn',short=j.name.replace(/\s+\/\s+.*$/,'');
  const [,area,rest]=/^([^:]{2,30}):\s*(.+)$/.exec(short)||[],text=rest||short;
  return {...plainLane(`dispatch-${only.id}:${k}`,j.name,'rocket',state,{pass:'passed',fail:'failed',run:j.state==='pending'?'queued':'running'}[state]||j.state,`${j.name}.\n${area?`E2E area: ${area}. `:''}Part of ${only.name}.`),gate:false,area,label:text.length>36?`${text.slice(0,35)}…`:text,waiting:j.state==='pending'};});
 return members.map(m=>{const all=m.jobs||{},j=all.tests?.total?all.tests:all,unit=all.tests?.total?'tests':'jobs',good=j.passed||0,fail=j.failed||0,busy=j.running||0,total=good+fail+busy;
  // A job that already failed fails the run, even while its other jobs still run.
  const state=(GATE_STATE[m.state]||'run')==='run'&&fail>0?'fail':GATE_STATE[m.state]||'run';
  const plumb=unit==='tests'?(all.passed||0)+(all.failed||0)+(all.running||0)-total:0,attempt=m.attempt>1?` Attempt ${m.attempt}.`:'';
  const note=[m.note||'',plumb?`Plus ${plural(plumb,'setup or summary job')} (${all.passed||0}/${(all.passed||0)+(all.failed||0)+(all.running||0)} jobs passed in all).`:'',attempt.trim()].filter(Boolean).join(' ');
  const a=Date.parse(m.startedAt),b=state==='run'?Date.now():Date.parse(m.updatedAt);
  // A run on an earlier head says nothing about this one: it is not dispatched here yet, and its old result is history.
  if(m.state==='stale')return {...plainLane(`dispatch-${m.id}`,m.name,'rocket','skip','not dispatched',[`Not dispatched on this head yet.`,total?`Last run on an earlier head: ${good}/${total} jobs passed${fail?`, ${fail} failed`:''}.`:'',m.note||''].filter(Boolean).join('\n')),
   gate:false,label:m.name.length>36?`${m.name.slice(0,35)}…`:m.name,stale:true,lastState:m.ranState,where:'earlier head',whereNote:'Its last run was on an earlier head.'};
  return {id:`dispatch-${m.id}`,name:m.name,label:m.name.length>36?`${m.name.slice(0,35)}…`:m.name,icon:'rocket',state,unit,reason:note,waiting:m.state==='pending'&&!good&&!fail,
   stale:m.state==='stale',where:m.state==='stale'?'earlier head':m.setup?'setup failed':m.phases?.length===1&&PHASE_WHERE[m.phases[0]]?PHASE_WHERE[m.phases[0]]:m.bound==='time'?'from main':'',whereNote:m.bound==='time'?'Ran from the default branch; matched to this head by PR number and start time.':'',
   passed:good,failed:fail,running:busy,skipped:j.skipped||0,ran:total,ticks:Array.from({length:good},(_,i)=>(i+1)/Math.max(1,total)),fticks:Array.from({length:fail},(_,i)=>(good+i+1)/Math.max(1,total)),end:1,mins:Number.isFinite(a)&&Number.isFinite(b)&&b>=a?clockMins(b-a):''};});
}
/* E2E a project runs inside CI, as its adapter names it: a Selected lane for the job that picks the suites from the
   change, then one Results lane per suite that ran. A change that needs none of them has nothing to run. */
function e2eLanes(pr,now=Date.now()){
 const rules=projectOf(pr)?.e2e;if(!rules)return null;
 const {own,at}=checkTimes(pr,now),sel=own.filter(x=>x.c.e2e==='select');
 const suites=rules.suites.map(name=>[name,own.filter(x=>x.c.e2e===name)]).filter(([,l])=>l.length);
 if(!sel.length&&!suites.length)return [];
 const picked=suites.filter(([,l])=>l.some(x=>x.s!=='skipped')),names=l=>l.map(([n])=>n).join(', ');
 const st=sel.some(x=>['failed','blocked'].includes(x.s))?'fail':sel.some(x=>['running','pending'].includes(x.s))||!sel.length&&!picked.length?'run':'pass';
 const word=st==='fail'?'selection failed':st==='run'?'selecting':picked.length?`${picked.length} of ${suites.length} suites`:'none needed';
 const why=st==='fail'?`The job that picks the E2E suites failed: ${sel.filter(x=>['failed','blocked'].includes(x.s)).map(x=>x.c.name||x.c.context).join(', ')}.`
  :st==='run'?'The E2E suites for this change are being selected.'
  :picked.length?`Selected for this change: ${names(picked)}.${picked.length<suites.length?` Not needed: ${names(suites.filter(e=>!picked.includes(e)))}.`:''}`
  :`This change needs none of the E2E suites (${names(suites)}), so none ran.`;
 const b=Math.max(...sel.map(x=>x.b).filter(Number.isFinite)),done=st!=='run'&&Number.isFinite(b);
 const lane={...plainLane('e2e-select','Selected','search',st,word,why),label:'Selected',ticks:st==='pass'&&done?[at(b)]:[],fticks:st==='fail'&&done?[at(b)]:[],end:st==='run'?1:done?at(b):1,members:sel.map(x=>checkKey(x.c))};
 return [lane,...picked.map(([name,l])=>groupLane(`e2e:${name}`,name,l,at,now))];
}
/* The tests of a dispatched run are the ones the PR's risk plan picked from its changed files, not the Advisor's. They
   come first so the caption over the top lane heads them; workflows that start on push follow, each tagged so. */
const planCaption=cats=>{const plan=c=>/^dispatch-(?!none)/.test(c.id)&&!c.stale;if(!cats.some(plan))return cats;
 return [...cats.filter(plan),...cats.filter(c=>!plan(c))].map((c,k)=>k?c:{...c,caption:"Dispatched tests: chosen by the PR's risk plan"});};
const prIslands=pr=>({[JS.commit]:gateLanes(pr,JS.commit),[JS.push]:gateLanes(pr,JS.push),[JS.ci]:[...hostedLanes(pr,false),...gateLanes(pr,JS.ci)],[JS.images]:hostedLanes(pr,true),[JS.ready]:gateLanes(pr,JS.ready),[JS.rabbit]:gateLanes(pr,JS.rabbit),[JS.review]:gateLanes(pr,JS.review),[JS.e2e]:planCaption(byArea(e2eLanes(pr)??(h=>h.length&&!dispatchMembers(pr).length?h:[...h,...dispatchLanes(pr)])(hostedE2ELanes(pr)))),[JS.queue]:gateLanes(pr,JS.queue)});
/* Lanes for the other stations, each showing something the PR, CI and Review stations do not: the project's own
   contribution policy and related work at Issue, a changelog entry at PR, the repair's proof and the local check groups
   at Checks, and reviewer follow-up, base drift and branch protection at Queue. */
// Each open CodeRabbit thread is its own lane: its title, where it is, and how severe CodeRabbit rated it.
// A finding that blocks the station (its branch requires every conversation resolved) fails whatever its severity.
const findingLane=(it,k,blocks=false)=>{const sev=String(it.severity||'').toLowerCase(),at=it.path?`${it.path.split('/').pop()}${it.line?`:${it.line}`:''}`:'';
 return {...plainLane(`coderabbit:${k}`,it.title,'alert',blocks||['critical','major'].includes(sev)||!sev?'fail':'warn',sev||'finding',[`${it.title}.`,[it.category,it.severity,it.effort].filter(Boolean).join(' · '),it.path&&`${it.path}${it.line?` line ${it.line}`:''}`].filter(Boolean).join('\n')),
  label:it.title.length>48?`${it.title.slice(0,47)}…`:it.title,finding:true,where:at,whereNote:it.path||''};};
const plainLane=(id,name,icon,state,word,reason)=>({id,gate:true,name,label:name,icon,state,word,reason,passed:state==='pass'?1:0,failed:state==='fail'?1:0,running:state==='run'?1:0,skipped:state==='skip'?1:0,ran:state==='skip'?0:1,ticks:state==='pass'?[1]:[],fticks:state==='fail'?[1]:[],end:state==='skip'?0:1,mins:''});
const AI_MENTION=/\b(?:AI|Codex|Claude|Copilot|Cursor|ChatGPT|GPT-?\d|Gemini|LLM|AI[- ]assisted|AI[- ]generated|coding agent)\b/;
const policyCheck=c=>!c?null:/^(SUCCESS|NEUTRAL)$/i.test(c.conclusion||c.state||'')?'pass':/^(FAILURE|ERROR|TIMED_OUT|CANCELLED|ACTION_REQUIRED)$/i.test(c.conclusion||c.state||'')?'fail':'run';
function issueLanes(pr){
 const policy=new Set((state.projects.find(p=>p.repo.toLowerCase()===String(pr.repo||'').toLowerCase())?.policy||[]).map(x=>x.id));
 const issues=linkedIssues(pr),rollup=pr.statusCheckRollup||[],home=projectByRepo(pr.repo)?.defaultBranch;
 const says=k=>issues.filter(i=>i.kind===k).map(i=>`#${i.number}`).join(', ');
 const why=issues.length&&[issues.some(i=>i.kind==='closes'&&!i.fromBody)&&'The PR closes it on merge.',
  says('closes')&&issues[0].fromBody&&`The description says it fixes ${says('closes')}. GitHub closes an issue on merge only from a PR into ${home||'the default branch'}, so it stays open until closed by hand.`,
  says('advances')&&`The description says it advances ${says('advances')}, which stays open after merge.`].filter(Boolean).join(' ');
 const out=[plainLane('issue','Linked issue','inbox',issues.length?'pass':policy.has('issue-first')?'fail':'warn',issues.length?issues.map(i=>`#${i.number}`).join(', '):'no issue linked',issues.length?why:policy.has('issue-first')?'This project asks for an issue discussed before the PR.':'No issue is linked with Fixes or Closes.')];
 if(policy.has('ai-disclosure')){const ok=AI_MENTION.test(pr.body||'');out.push(plainLane('ai-disclosure','AI disclosure','sparkles',ok?'pass':'fail',ok?'in description':'not found',ok?'The PR description says how AI helped, as this project requires.':'This project requires the PR description to say how AI helped; none was found.'));}
 if(policy.has('cla'))out.push(policyLane(rollup,'cla',/\bcla\b/i,'CLA'));
 return out;
}
function policyLane(rollup,id,rx,name){
 const c=rollup.find(c=>rx.test(c.name||c.context||'')),st=policyCheck(c);
 return plainLane(id,name,'shield',st||'warn',st==='pass'?'passed':st==='fail'?'failed':st==='run'?'running':'no check',c?`${c.name||c.context} on GitHub.`:`This project requires ${name}; no ${name} check reported on this head.`);
}
// What the Commit station adds to commit signatures: the project's sign-off rule, which every commit has to meet.
function commitLanes(pr){
 const policy=new Set((state.projects.find(p=>p.repo.toLowerCase()===String(pr.repo||'').toLowerCase())?.policy||[]).map(x=>x.id));
 return policy.has('dco')?[policyLane(pr.statusCheckRollup||[],'dco',/\bdco\b/i,'DCO sign-off')]:[];
}
/* The repository's own git hooks, by the stage git runs them at, from its pre-commit config. Pre-commit and commit-msg
   hooks run inside git commit before the commit exists, post-commit hooks after it, pre-push hooks before the push.
   Whether they ran comes from Warp Speed's record of git commit and git push; without a config the git lane stays as is. */
const HOOK_STAGES=[['pre-commit','Pre-commit hooks','l-commit',JS.commit],['commit-msg','Commit message hooks','l-commit',JS.commit],['post-commit','Post-commit hooks','l-commit',JS.commit],['pre-push','Pre-push hooks','l-push',JS.push]];
function hookLanes(locals,pr,station){
 const cfg=pr.readiness?.hooks;
 return HOOK_STAGES.filter(x=>x[3]===station).flatMap(([stage,name,from])=>{
  const ran=locals.find(l=>l.id===from);if(!ran)return [];
  if(!cfg)return ['pre-commit','pre-push'].includes(stage)?[ran]:[];
  const list=cfg.hooks.filter(h=>h.stages.includes(stage)).map(h=>h.name||h.id);
  if(!list.length)return [];
  return [{...ran,id:`${from}-${stage}`,name,label:`${name} (${list.length})`,reason:`${ran.reason}
${cfg.file} declares ${plural(list.length,'hook')} at ${stage}: ${list.slice(0,12).join(', ')}${list.length>12?`, and ${list.length-12} more`:''}.`}];
 });
}
/* One lane per local check group, from every check command the newest run with any recorded for this PR, at any stage.
   A command run again counts by its latest exit. A group with no command is "not run": Warp Speed has no local record of
   it, which is not the same as passing. */
function localLanes(run,pr){
 const rec=localRecord(pr),live=rec?.run.status==='running',seen=new Map(),when=rec?` (Warp Speed run ${relative(rec.run.startedAt)})`:'';
 for(const c of rec?.cmds||[])if(c.exit!=null||live){const k=sameCheck(c.cmd);seen.delete(k);seen.set(k,[c.cmd,c.exit]);}
 const runs=[...seen.values()];
 return LOCAL_CHECKS.map(([id,name,ic])=>{
  const hook=HOOK_LANES.has(id),verb=id==='l-push'?'push':'commit';
  // A git commit or push run again replaces the attempt before it, whatever its message file or flags: its hooks ran last.
  const all=runs.filter(([cmd])=>localKinds(cmd).some(k=>k[0]===id)),mine=hook?all.slice(-1):all;
  if(!mine.length)return plainLane(id,name,ic,'skip',rec?(hook?`no ${verb}`:'not run'):'no record',rec?(hook?`No git ${verb} ran in the latest Warp Speed run${when}, so its hooks did not run.`:`No command in this group ran in the latest local checks${when}.`):run?'No Warp Speed run on this PR ran a local check command. Checks run outside Warp Speed, by another agent or in a terminal, are not visible here.':'No Warp Speed run has worked on this PR, so there is no local record. Checks run outside Warp Speed, by another agent or in a terminal, are not visible here.');
  const bad=mine.filter(([,e])=>e!=null&&e!=='0'),busy=mine.filter(([,e])=>e==null),ok=mine.length-bad.length-busy.length;
  const bypassed=hook&&!bad.length&&!busy.length&&mine.every(([cmd])=>skippedHooks(cmd));
  const state=bad.length?'fail':busy.length?'run':bypassed?'warn':'pass',word=bad.length?`${bad.length} failed`:busy.length?'running':bypassed?'hooks skipped':`${ok}/${mine.length} passed`;
  const spread=n=>Array.from({length:n},(_,k)=>(k+1)/mine.length);
  return {...plainLane(id,name,ic,state,word,''),passed:ok,failed:bad.length,running:busy.length,ran:mine.length,ticks:spread(ok),fticks:spread(bad.length).map(t=>Math.min(1,t+ok/mine.length)),end:1,reason:`Ran locally${when}.\n${mine.map(([cmd,e])=>`${cmd.replace(/^\/bin\/\w+ -lc /,'').slice(0,140)}: ${e==null?'running':e==='0'?'passed':`exit ${e}`}`).join('\n')}`};
 });
}
const BOT=l=>/\[bot\]$|^(coderabbitai|copilot|github-actions|dependabot)/i.test(l||'');
/* Reviewers whose latest review asks for something (changes requested, or a comment with a body), each with whether the
   author has replied since and whether a re-review is requested. Inline thread replies count as a reply. */
function reviewerAsks(pr){
 const me=String(pr.author?.login||'').toLowerCase(),latest=new Map();
 for(const r of pr.reviews||[]){const who=r.author?.login;if(!who||who.toLowerCase()===me||BOT(who))continue;latest.set(who,r);}
 const mine=[...(pr.comments||[]),...(pr.reviews||[])].filter(c=>String(c.author?.login||'').toLowerCase()===me).map(c=>Date.parse(c.createdAt||c.submittedAt)).filter(Number.isFinite);
 const asked=new Set((pr.reviewRequests||[]).map(r=>String(r.login||'').toLowerCase()));
 return [...latest].filter(([,r])=>r.state==='CHANGES_REQUESTED'||r.state==='COMMENTED'&&String(r.body||'').trim()).map(([who,r])=>({who,changes:r.state==='CHANGES_REQUESTED',answered:mine.some(t=>t>Date.parse(r.submittedAt)),requested:asked.has(who.toLowerCase())}));
}
// What the other stations do not show: whether reviewers were answered and asked again, whether the base moved, and
// whether GitHub's branch protection would let it merge.
function queueLanes(pr){
 const out=[],asks=reviewerAsks(pr),open=asks.filter(a=>!a.answered),names=l=>nameList(l.map(a=>'@'+a.who));
 if(asks.length)out.push(plainLane('q-answered','Reviewers answered','message',open.length?'warn':'pass',open.length?`${open.length} waiting`:`${asks.length} answered`,open.length?`No reply from you since the latest review by ${names(open)}.`:`You replied after the latest review by ${names(asks)}.`));
 const changes=asks.filter(a=>a.changes),notAsked=changes.filter(a=>!a.requested);
 if(changes.length)out.push(plainLane('q-rereview','Re-review requested','user',notAsked.length?'warn':'pass',notAsked.length?'not requested':'requested',notAsked.length?`${names(notAsked)} requested changes and has not been asked to review again.`:`${names(changes)} has been asked to review again.`));
 if(pr.mergeStateStatus==='BEHIND')out.push(plainLane('behind','Up to date with base','merge','warn','behind base','The base branch has moved; update the branch before it can merge.'));
 const gate=pr.state==='MERGED'?['pass','merged','GitHub merged it.']:landed(pr)?['pass','merged upstream',creditNote(pr)]:{CLEAN:['pass','can merge','GitHub reports every required check and review is satisfied.'],BLOCKED:['warn','blocked','GitHub reports a required review or check is not satisfied yet.'],UNSTABLE:['warn','unstable','Mergeable, but a check that is not required is failing.']}[pr.mergeStateStatus];
 if(gate)out.push(plainLane('q-merge','Branch protection','layers',...gate));
 return out;
}
/* The check before a person is asked to review: every station is green on this head, nothing is still running or
   stale, Warp Speed is not still working on the PR, its latest round did not end failed, and the commits, threads and
   base are clean. A PR this lane does not pass is not handed to a human. */
const HANDOFF_STATIONS=[JS.ci,JS.images,JS.review,JS.rabbit,JS.e2e];
function handoffLane(pr,islands,own){
 if(pr.state!=='OPEN'||landed(pr))return null;
 const rows=readyRows(pr),row=id=>rows.find(x=>x.id===id),ready=pr.readiness?.head===pr.headRefOid?pr.readiness:null,out=[];
 const add=(state,text)=>out.push({state,text}),names=l=>nameList(l.map(c=>c.label||c.name));
 if(!ready)add('warn','Readiness has not been read on this head yet.');
 if(pr.isDraft)add('warn','Still a draft.');
 for(const i of HANDOFF_STATIONS){
  const name=JOURNEY_STATIONS[i][1],all=islands[i]||[],lanes=all.filter(l=>!l.stale);
  // Minor CodeRabbit findings are advice the author may leave open; the threads check below still counts them.
  const minor=lanes.filter(l=>l.finding&&l.state==='warn'),judged=lanes.filter(l=>!minor.includes(l));
  const bad=judged.filter(l=>l.state==='fail'),busy=judged.filter(l=>l.state==='run'),odd=judged.filter(l=>l.state==='warn');
  if(bad.length)add('fail',`${name}: ${bad.length} not green (${names(bad)}).`);
  else if(busy.length)add('run',`${name}: ${busy.length} still running (${names(busy)}).`);
  else if(odd.length)add('warn',`${name}: not verified (${names(odd)}).`);
  else if(!lanes.length&&all.length)add('fail',`${name}: its last result is from an earlier head; nothing ran on this one.`);
  else if(!lanes.length)add(i===JS.e2e?'pass':'warn',i===JS.e2e?'E2E: none selected for this change.':`${name}: no result on this head.`);
  else add('pass',`${name}: ${judged.filter(l=>l.state==='pass').length} passed${judged.some(l=>l.state==='skip')?`, ${judged.filter(l=>l.state==='skip').length} skipped`:''}${minor.length?`, ${plural(minor.length,'minor finding')} left as advice`:''}.`);
 }
 if(own.pending>0)add('run',`CI: ${plural(own.pending,'check')} still pending on this head.`);
 const sig=row('signatures'),threads=(ready?.rows||[]).find(x=>x.id==='findings');
 if(sig)add(sig.state==='passed'?'pass':READY_BAD.includes(sig.state)?'fail':'warn',sig.state==='passed'?'Every commit is signed and verified.':`Signatures: ${sig.reason||sig.state}`);
 if(threads)add(threads.state==='passed'||threads.state==='advisory'?'pass':READY_BAD.includes(threads.state)?'fail':'warn',threads.state==='passed'?'No review threads are open.':`Threads: ${threads.reason||threads.state}`);
 if(pr.mergeable==='CONFLICTING'||pr.mergeStateStatus==='DIRTY')add('fail','Conflicts with the base branch.');
 else if(pr.mergeable==='MERGEABLE')add('pass',`No conflicts with ${pr.baseRefName||'the base branch'}.`);
 const busy=state.runs.find(r=>r.status==='running'&&!sideRun(r)&&r.prIds?.includes(pr.id));
 if(busy)add('run',`Warp Speed is still working on it: ${busy.phase||'a run is in progress'}.`);
 const end=tlHeads.get(pr.id);
 if(end?.kind==='fail'&&!end.outside)add('fail',`The latest round, R${end.no}, ended failed: ${end.text}.`);
 if(ready?.summary?.state==='blocked')add('fail',`Readiness: ${ready.summary.detail}`);
 const n=s=>out.filter(x=>x.state===s).length,st=n('fail')?'fail':n('run')?'run':n('warn')?'warn':'pass';
 const word={fail:`${n('fail')} not green`,run:'checking',warn:'not verified',pass:'safe to ask'}[st];
 const lead={fail:'Not safe to ask for a review yet.',run:'Not safe to ask yet: something is still running.',warn:'Not verified: Warp Speed could not confirm every station.',pass:'Every station is green on this head. It is safe to ask a person to review.'}[st];
 const mark={pass:'\u2713',fail:'\u2717',run:'\u2026',warn:'?'};
 return {...plainLane('q-handoff','Safe to ask for review','shield',st,word,`${lead}\n${out.map(x=>`${mark[x.state]} ${x.text}`).join('\n')}`),checks:out};
}
// What the PR station adds for a contribution: a changelog entry where the project asks for one.
function prLanes(pr){
 const policy=new Set((state.projects.find(p=>p.repo.toLowerCase()===String(pr.repo||'').toLowerCase())?.policy||[]).map(x=>x.id)),out=[];
 if(policy.has('changelog')&&Array.isArray(pr.files)){const hit=pr.files.find(f=>/(?:^|\/)(?:CHANGELOG|CHANGES|HISTORY)(?:\.\w+)?$|(?:^|\/)changelog\.d\//i.test(f.path||''));
  out.push(plainLane('changelog','Changelog entry','file',hit?'pass':'warn',hit?'included':'none',hit?`${hit.path} is in this PR.`:'This project asks for a changelog entry for user-visible changes; none is in this PR.'));}
 return out;
}
const PROOF_NAME={reproduce:'Reproduced on base',fixed:'Fixed on head',exercised:'Exercised',acceptance:'Acceptance',unchanged:'Behavior unchanged'};
const PROOF_LANE={passed:['pass','passed'],failed:['fail','failed'],'not-run':['warn','not run'],'env-blocked':['warn','environment blocked']};
// What the repair proved, from the agent's result: the same proof a review asks for, shown before the local runs.
function proofLanes(run,pr){
 return (run?.prNext?.[pr.number]?.proof||[]).map((p,i)=>{const [st,word]=PROOF_LANE[p.state];return plainLane(`proof-${i}`,PROOF_NAME[p.step],'flask',st,word,p.detail||'');});
}
// Other issues and PRs that reviewers point to: their merge order or overlap can matter, as with a fix that depends on another.
/* Before and after pictures and a comment saved for the PR: a lane at Approval that opens them. It is evidence for the
   reviewer, not a check, so it counts toward no station. */
const testingCache=new Map();
function currentTestingCache(pr){
 const c=testingCache.get(pr.id);
 return c?.data?.comparisonHead&&c.data.comparisonHead!==pr.headRefOid?null:c;
}
function testingFor(pr){
 const c=currentTestingCache(pr);
 const ran=state.runs.some(r=>r.intent==='testing'&&r.prIds?.includes(pr.id)&&Date.parse(r.finishedAt||0)>(c?.at||0));
 if(readsFor(pr)&&!c?.loading&&(!c||ran||Date.now()-c.at>60000)){
  testingCache.set(pr.id,{...c,loading:true});
  api(`/api/prs/${pr.id}/testing`).then(data=>{const was=JSON.stringify(c?.data||null);testingCache.set(pr.id,{data,at:Date.now()});if(JSON.stringify(data)!==was)renderSoon();},()=>testingCache.set(pr.id,{...c,loading:false,at:Date.now()}));
 }
 return c?.data||null;
}
const evidenceRun=pr=>state.runs.find(r=>r.intent==='testing'&&['running','queued'].includes(r.status)&&r.prIds?.includes(pr.id));
// The Brev instance the latest finished Testing run asked for, when nothing has been saved since: the user approves it.
const lastTesting=pr=>state.runs.filter(r=>r.intent==='testing'&&r.prIds?.includes(pr.id)&&r.finishedAt).sort((a,b)=>String(b.finishedAt).localeCompare(String(a.finishedAt)))[0];
function gpuProposal(pr,t){
 const run=lastTesting(pr),e=run?.prNext?.[pr.number];
 return e?.next==='approve-gpu'&&e.gpu&&!(t?.at&&Date.parse(t.at)>Date.parse(run.finishedAt))?e.gpu:null;
}
// A test that found nothing a user could see (a CI, test or docs change) saves only problem.md saying why; that is a result.
const noVisibleChange=(pr,t)=>Boolean(t?.problem&&!t.images?.length&&!t.comment&&lastTesting(pr)?.prNext?.[pr.number]?.outcome==='nothing-to-fix');
const testingSettled=pr=>(t=>Boolean(t?.images?.length||t?.comment||noVisibleChange(pr,t)||testingCovered(pr)))(testingFor(pr));
const gpuText=g=>`one Brev ${g.type}${g.gpu?` (${g.gpu})`:''} at $${g.price.toFixed(2)}/hr`;
async function startTesting(pr,gpu){const p=pr&&projectOf(pr);if(!p||evidenceRun(pr))return;
 try{const run=await api('/api/commands',{command:'repair',intent:'testing',target:p.id,prIds:[pr.id],prUrls:'',publish:false,fullAccess:true,workspace:'',...(gpu&&{gpu}),...(state.settings?.cursorWriteBlocked&&{agent:'codex'})});state.runs=[run,...state.runs];testingCache.delete(pr.id);toast(`Testing #${pr.number} before and after${gpu?` on ${(g=>g?.type===gpu?gpuText(g):`one Brev ${gpu}`)(gpuProposal(pr,testingFor(pr)))}, deleted when the test ends`:''}. Nothing is posted.`);render();}catch(e){toast(e.message,'error');}}
async function testSelected(){const p=project();if(!p)return;const all=projectPRs(p);
 for(const pr of ui.selectedPRs.map(id=>all.find(x=>x.id===id)).filter(pr=>pr?.state==='OPEN'&&!evidenceRun(pr)))await startTesting(pr);}
function testingLane(pr){
 const t=testingFor(pr),n=t?.images?.length||0;
 if(evidenceRun(pr))return [{...plainLane('q-testing','Testing','camera','run','testing',`Testing #${pr.number} before and after its change. The pictures and comment land here when it is done, and the comment is posted on the PR.`),info:true}];
 if(t?.comparisonHead)return [{...plainLane('q-testing','Testing','camera','wait','saved comparison',`Open the before and after evidence for ${t.comparisonHead.slice(0,7)}.`),info:true,act:'openTesting',prId:pr.id}];
 const g=gpuProposal(pr,t);
 if(g)return [{...plainLane('q-testing','Testing','camera','wait','needs a GPU box',`This machine cannot run the scenario${g.why?`: ${g.why}`:''}. Warp Speed tests #${pr.number} on ${gpuText(g)} and deletes it when the test ends; click if it has not started.`),info:true,act:'approveGpu',prId:pr.id}];
 // The lane only reports; the test starts from Start testing in the ready-for-review action bar.
 const cov=!n&&!t?.comment&&testingCovered(pr),why=pr.testingWhy?.head===pr.headRefOid?pr.testingWhy:null;
 if(!n&&!t?.comment&&e2eCovered(pr)&&why?.covers===false)return [{...plainLane('q-testing','Testing','camera','warn','E2E misses the fix',`The E2E on ${String(pr.headRefOid).slice(0,7)} passed but none of its scenarios reaches what this PR fixes: ${why.summary}`),info:true,act:'openTesting',prId:pr.id}];
 if(cov)return [{...plainLane('q-testing','Testing','camera','pass','covered by E2E',`The E2E dispatched for ${String(pr.headRefOid).slice(0,7)} already ran ${plural(cov.names.length,'scenario')} in a real runtime and all passed, so no separate test runs. Open for the testing comment.`),info:true,act:'openTesting',prId:pr.id}];
 if(!n&&!t?.comment&&!t?.problem)return [{...plainLane('q-testing','Testing','camera','wait','none yet',`No before and after pictures or comment saved for #${pr.number} yet. Once it is ready for review, Start testing in the action bar saves them here.`),info:true}];
 const word=[n&&plural(n,'picture'),t.comment&&'comment'].filter(Boolean).join(' · ');
 if(!word&&noVisibleChange(pr,t))return [{...plainLane('q-testing','Testing','camera','skip','no visible change',`Nothing to picture for #${pr.number}: ${t.problem}`),info:true,act:'openTesting',prId:pr.id}];
 if(!word)return [{...plainLane('q-testing','Testing','camera','fail','not saved',`The last before and after test of #${pr.number} saved no pictures. Open it for why, and for the testing comment to post.`),info:true,act:'openTesting',prId:pr.id}];
 return [{...plainLane('q-testing','Testing','camera','pass',word,`Before and after evidence for #${pr.number}, saved ${relative(t.at)}. Open to view, download or copy the comment.`),info:true,act:'openTesting',prId:pr.id}];
}
const testingSrc=(pr,f,download)=>`/api/prs/${encodeURIComponent(pr.id)}/testing/${encodeURIComponent(f.name)}${f.head?`?head=${encodeURIComponent(f.head)}${download?'&download':''}`:download?'?download':''}`;
const testingTabs=new Map();
function testingDialog(pr){
 const c=currentTestingCache(pr);
 if(!c?.data&&!c?.loading){testingCache.set(pr.id,{...c,loading:true});api(`/api/prs/${pr.id}/testing`).then(data=>{testingCache.set(pr.id,{data,at:Date.now()});refreshModal();},()=>testingCache.set(pr.id,{...c,loading:false,at:Date.now()}));}
 const t=c?.data||{images:[],comment:''};
 const fig=f=>f?`<figure class="testing-shot"><figcaption><code title="${esc(f.name)}">${esc(f.name)}</code><a class="icon-button" href="${esc(testingSrc(pr,f,true))}" download="${esc(f.name)}" title="Download ${esc(f.name)}" aria-label="Download ${esc(f.name)}">${icon('download')}</a></figcaption><a href="${esc(testingSrc(pr,f))}" target="_blank" rel="noopener noreferrer"><img src="${esc(testingSrc(pr,f))}" alt="${esc(f.label||f.name)}"${f.width&&f.height?` style="aspect-ratio:${f.width}/${f.height}"`:''}></a>${f.label?`<p class="hint">${esc(f.label)}</p>`:''}</figure>`:'<span class="testing-gap"></span>';
 // Pictures pair by name, 14127-before-2.png with 14127-after-2.png, so each row shows one scenario before and after.
 const ratio=f=>f?.width&&f?.height?f.height/f.width:.6,rows=[],key=f=>f.name.replace(/-(before|after)(?=[-.])/,'');
 for(const f of t.images){const id=t.comparisonHead?'comparison':key(f);let r=rows.find(r=>r.key===id&&f.side&&!r[f.side]);if(!r||!f.side){r={key:f.side?id:f.name};rows.push(r);}r[f.side||'before']=f;}
 rows.sort((x,y)=>x.key.replace(/\.\w+$/,'').localeCompare(y.key.replace(/\.\w+$/,''),undefined,{numeric:true}));
 const k=rows.reduce((n,r)=>n+Math.max(ratio(r.before),ratio(r.after)),0).toFixed(4);
 const head=`<div class="dialog-head"><span class="dialog-icon lane-icon is-pass">${icon('camera')}</span><div><h2 id="dialog-title">Testing · #${esc(pr.number)}</h2><p>${esc(pr.title||'')}${t.at?` · saved ${esc(exactTime(t.at))}`:''}</p></div></div>`;
 if(!t.images.length){
  // No pictures: what was tested goes on the PR as a comment, and why there are no pictures has its own tab.
  const d=t.draft,cov=testingCovered(pr),miss=e2eCovered(pr)&&pr.testingWhy?.head===pr.headRefOid&&pr.testingWhy.covers===false?pr.testingWhy:null,why=cov?'covered':miss?.summary||t.problem;
  const tabs=[d&&['comment','Comment'],why&&['why',cov?'Covered by E2E':miss?'E2E misses the fix':'Why no pictures']].filter(Boolean);
  const tab=tabs.some(([k])=>k===testingTabs.get(pr.id))?testingTabs.get(pr.id):tabs[0]?.[0];
  const bar=tabs.length>1?`<div class="testing-tabs" role="tablist">${tabs.map(([k,l])=>`<button type="button" role="tab" aria-selected="${k===tab}" class="${k===tab?'active':''}" data-do="testingTab" data-id="${esc(pr.id)}" data-tab="${k}">${l}</button>`).join('')}</div>`:'';
  const posted=d?.posted;
  if(d?.explaining&&!c.poll){c.poll=setTimeout(()=>{testingCache.delete(pr.id);refreshModal();},15000);}
  const comment=d?`<section class="testing-comment">${d.explaining?`<p class="testing-posted">${icon('sparkles')}Writing why these scenarios test the fix…</p>`:''}${posted?`<p class="testing-posted">${icon('check')}Posted ${esc(relative(posted.at))} · <a href="${esc(posted.url)}" target="_blank" rel="noopener noreferrer">view on GitHub</a></p>`:''}<textarea id="testing-draft" spellcheck="true" aria-label="Testing comment">${esc(d.body)}</textarea></section>`
   :`<p class="hint">${t.quiet?'This project takes no AI-written comments, so Warp Speed drafts none. Write your own on the PR.':`Nothing has tested ${esc(String(pr.headRefOid||'').slice(0,7))} yet, so there is no testing comment to post.`}</p>`;
  const groups=cov?e2eScenarios(cov.names):[],n=groups.reduce((k,g)=>k+g.items.length,0);
  const covered=`<section class="testing-problem testing-covered"><h3>Covered by E2E</h3><p>The E2E dispatched for <code>${esc(String(pr.headRefOid).slice(0,7))}</code> ran ${plural(n,'scenario')} in a real runtime and all passed, so a separate before and after test would only repeat it. <a href="${esc(cov?.url||'')}" target="_blank" rel="noopener noreferrer">View the run</a></p>
   ${groups.map(g=>`<div class="cov-group"><h4>${esc(g.area)}</h4><ul>${g.items.map(i=>`<li><span>${esc(i.what)}</span>${i.tags.map(x=>`<em>${esc(x)}</em>`).join('')}${i.when.length?`<small>${esc(i.when.join(', '))}</small>`:''}</li>`).join('')}</ul></div>`).join('')}</section>`;
  const body=tab==='why'?(cov?covered:`<section class="testing-problem"><h3>${miss?'The E2E passed but does not test the fix':'Why there are no pictures'}</h3><p>${esc(why)}</p></section>`):comment;
  return `${head}<div class="testing no-shots"><div class="testing-text">${bar}${body}</div></div>
 <footer class="dialog-actions">${d&&tab==='comment'?`<button type="button" class="button ghost" data-do="copyTesting" data-id="${esc(pr.id)}">${icon('copy')}<span>Copy</span></button><button type="button" class="button primary" data-do="postTesting" data-id="${esc(pr.id)}"${posted?.head===d.head&&posted?' disabled':''}>${icon('send')}${posted?'Posted':'Post to GitHub'}</button>`:''}<button type="button" class="button" data-do="closeModal">Close</button></footer>`;
 }
 return `${head}
 <div class="testing">
  <div class="testing-text">
   ${t.comparisonHead?`<section class="testing-problem"><h3>Saved comparison</h3><p>Before and after evidence from earlier work on <code>${esc(t.comparisonHead.slice(0,7))}</code>. The captions describe how each image was produced.</p></section>`:`
   ${t.problem?`<section class="testing-problem"><h3>The problem</h3><p>${esc(t.problem)}</p></section>`:''}
   ${t.comment?`<section class="testing-comment"><header><h3>Comment</h3><button type="button" class="button ghost small" data-do="copyTesting" data-id="${esc(pr.id)}">${icon('copy')}<span>Copy</span></button></header><pre id="testing-comment">${esc(t.comment)}</pre></section>`:''}
   <p class="hint">Warp Speed posts nothing. Attach the pictures and paste the comment on GitHub yourself.</p>`}
  </div>
  <div class="testing-shots" style="--rows:${rows.length};--k:${k}"><b class="testing-side">Before <small>merge base</small></b><b class="testing-side">After <small>this PR</small></b>${rows.map(r=>fig(r.before)+fig(r.after)).join('')}</div>
 </div>
 <footer class="dialog-actions">${t.images.length>1?`<button type="button" class="button ghost" data-do="downloadTesting" data-id="${esc(pr.id)}">${icon('download')}Download all</button>`:''}<button type="button" class="button" data-do="closeModal">Close</button></footer>`;
}
function relatedLane(pr){
 const me=String(pr.author?.login||'').toLowerCase(),own=new Set([pr.number,pr.epic?.number,...linkedIssues(pr).map(i=>i.number)].filter(Boolean)),seen=new Map();
 const repo=String(pr.repo||'').toLowerCase().replace('/','\\/');
 // "owner/repo #205" names another repository's #205, not this one's.
 const elsewhere=(text,m)=>/[\w.-]+\/[\w.-]+\s?$/.test(text.slice(0,m.index+(m[0].startsWith('#')?0:1)));
 for(const c of [...(pr.reviews||[]),...(pr.comments||[])]){const who=c.author?.login;if(!who||who.toLowerCase()===me||BOT(who))continue;
  const text=String(c.body||''),nums=[...[...text.matchAll(/(?:^|[\s(])#(\d{1,7})\b/g)].filter(m=>!elsewhere(text,m)),...text.matchAll(new RegExp(`github\\.com\\/${repo}\\/(?:issues|pull)\\/(\\d+)`,'gi'))].map(m=>Number(m[1]));
  for(const n of nums)if(!own.has(n)&&!seen.has(n))seen.set(n,who);}
 if(!seen.size)return [];
 const list=[...seen.keys()].slice(0,4).map(n=>`#${n}`).join(', '),who=nameList([...new Set(seen.values())].map(l=>'@'+l));
 // A pointer for you to read, not a check, so it is not counted at Issue.
 return [{...plainLane('related','Related work','link','warn',list,`${who} pointed to ${list}. Check whether either must land first, and say so in the PR or cover both orders with a test.`),info:true}];
}
/* What readiness knows about the PR, Review and CI stations: a short label, its tone and a hover summary of every gate. */
// ok-to-test is the approval that lets a PR's CI run (Prow), so it sits at CI, not with the review gates.
const STATION_OF=r=>IMAGE_ROWS.includes(r.id)?JS.images:r.id==='promotion'?JS.ready:r.kind==='checks'||r.id==='ok-to-test'?JS.ci:r.id==='signatures'?JS.commit:['merge','pull-ref','push-hooks'].includes(r.id)?JS.push:r.id==='dispatch'?JS.e2e:['human','protection','findings'].includes(r.id)?JS.queue:r.kind==='local'?JS.local:r.kind==='follow-up'?JS.queue:r.id==='coderabbit'?JS.rabbit:JS.review;
/* Review gates run in different places; the station caption cannot say which. An Advisor-style gate is a GitHub Actions
   workflow that starts after CI finishes, on the base branch's code, so it is not in the PR's checks list. */
const REVIEW_WHERE=x=>x.kind==='gate'?['GitHub Actions','Runs in GitHub Actions after CI finishes; it is not in the PR checks list.']:x.id==='coderabbit'?['GitHub app','Runs as the CodeRabbit GitHub app on each push; its findings are its open threads in the PR Files tab.']:x.id==='findings'?['GitHub','Open review threads on GitHub.']:x.id==='human'?['people','Maintainers reviewing on GitHub.']:null;
const READY_BAD=['failed','blocked','missing','stale'];
// A review gate after CI (the PR Advisor) is counted with the checks, but its failure is findings, not a broken check.
const gateCaption=pr=>{const g=readyRows(pr).find(x=>x.kind==='gate'&&STATION_OF(x)===JS.review&&x.state==='failed'),n=g?.tally?.blocking;
 return `${JOURNEY_STATIONS[JS.review][1]}: ${n?`${n} blocking ${n===1?'finding':'findings'}`:'failed'}`;};
function readinessStations(pr,subs){
 const rows=readyRows(pr),tones={},titles={};
 // Station tooltips say how to use the station; its state is on the station and its lanes.
 if(rows.some(x=>STATION_OF(x)===JS.ci)||hostedLanes(pr,false).length)titles[JS.ci]='Click CI to open its workflows and jobs.';
 const row=id=>rows.find(x=>x.id===id);
 const merge=row('pull-ref')||row('merge'),sig=row('signatures');
 if(merge&&READY_BAD.includes(merge.state)){subs[JS.push]=merge.id==='pull-ref'?'stale pull ref':'conflict';tones[JS.push]='fail';}
 if(sig?.state==='failed'){subs[JS.commit]='unsigned commits';tones[JS.commit]='fail';}
 else if(sig?.state==='passed'){subs[JS.commit]='signed';tones[JS.commit]='pass';}
 const review=rows.filter(x=>STATION_OF(x)===JS.review&&x.id!=='human');
 const bad=review.find(x=>READY_BAD.includes(x.state)),busy=review.find(x=>x.state==='running');
 // Labels fit one line under the station; the hover summary keeps the full gate name.
 const word=x=>x.name.split(/\s+/)[0];
 const short=x=>x.tally?.blocking!=null?`${x.tally.blocking} blocking`:x.id==='findings'?'open threads':x.id==='coderabbit'&&x.state==='failed'?'CodeRabbit changes':`${word(x)} ${x.state==='stale'?'stale':'failed'}`;
 if(bad){subs[JS.review]=short(bad);tones[JS.review]='fail';}
 else if(busy)subs[JS.review]=`${word(busy)} running`;
 else if(review.length&&!pr.isDraft&&review.every(x=>['passed','skipped'].includes(x.state))){subs[JS.review]='gates clear';tones[JS.review]='pass';}
 const fresh=pr.evidence?.head===pr.headRefOid,unrun=row('dispatch');
 const inCI=projectOf(pr)?.e2e?e2eLanes(pr):null;
 if(inCI?.[0]?.word==='none needed')subs[JS.e2e]='not needed';
 else if(!inCI&&!dispatchMembers(pr).length){subs[JS.e2e]=unrun?(unrun.state==='needs-assessment'?'activity unknown':'not run yet'):fresh?'none dispatched':'dispatched';if(unrun)tones[JS.e2e]='warn';}
 // E2E that runs inside CI qualifies the change as much as a dispatched run, so its failure turns this station red too.
 const ciE2E=row('checks:e2e');
 if(ciE2E&&READY_BAD.includes(ciE2E.state)){tones[JS.e2e]='fail';if(!dispatchMembers(pr).length)subs[JS.e2e]='CI E2E failed';}
 const human=row('human'),approved=human?.state==='passed'?humanVerdict(pr).approvers:[];
 if(approved.length){subs[JS.queue]=`approved by ${nameList(approved.map(l=>'@'+l))}`;tones[JS.queue]='pass';}
 else if(human&&READY_BAD.includes(human.state)){subs[JS.queue]='changes requested';tones[JS.queue]='fail';}
 else if(human&&!pr.isDraft)subs[JS.queue]='needs approval';
 return {tones,titles};
}
// The issue whose Warp Speed launch opened this PR, the point where the Research tab's issue journey handed it to Live.
function launchedFrom(pr){
 const urls=linkedIssues(pr).map(c=>c.url||`https://github.com/${pr.repo}/issues/${c.number}`);
 // A later PR on the same issue, such as one a Goal split off, was not opened by that issue's launch.
 const opened=r=>{const told=launchPRNumbers(r),end=Date.parse(r.finishedAt),made=Date.parse(pr.createdAt);
  return told.length?told.includes(pr.number):launchOwnsPR(r,pr)&&!(r.status!=='running'&&made>end+5*60000);};
 const url=urls.find(u=>state.runs.some(r=>r.issueTask==='implement'&&r.issueUrls?.includes(u)&&opened(r)));
 return url?{url,number:Number(url.split('/').pop())}:null;
}
// A CI failure that is only in image or CI E2E checks belongs to the Images station.
// Runs saved before Push replaced the PR station name it 'pr'.
const STATION_NAME={pr:'push'};
function imagesTrouble(pr,at,states=['failed','blocked']){
 if(at!==JS.ci)return at;
 const bad=ownChecks(pr).filter(c=>states.includes(checkState(c))),where=new Set(bad.map(hostedStation));
 return bad.length&&where.size===1&&!where.has('ci')?JS[[...where][0]]:at;
}
function liveFrame(pr,run,local,worktree=local){
 const s=pr.summary||{},checks=prSignals(pr).ci,folder=local?.path?.split('/').pop();
 const pushed=pushedTag(pr),last=run||runsForPR(pr).find(r=>r.kind==='command'&&!sideRun(r)&&!r.issueTask)||runsForPR(pr).find(r=>r.issueTask==='implement'&&r.agentStartedAt);
 // A run speaks for the head it started on or pushed. A head pushed after it, outside Warp Speed, has none of its trouble or checks.
 const onHead=r=>{const heads=[r?.prHeads?.[pr.id],r?.prResults?.find(x=>x.prId===pr.id)?.headAfter].filter(Boolean);return !r||r.status==='running'||!heads.length||heads.includes(pr.headRefOid);};
 const named=(onHead(last)&&last?.prTrouble?.[pr.id])||journeyTrouble(pr),trouble=imagesTrouble(pr,JS[STATION_NAME[named]||named]);
 const subs={[JS.push]:pushed||'pushed'},g=checks.gates||{};
 const own={passed:checks.passed-(g.passed||0),failed:checks.failed-(g.failed||0),pending:checks.pending-(g.pending||0),skipped:checks.skipped-(g.skipped||0),total:checks.total-(g.total||0)};
 if(own.total&&!own.pending)subs[JS.ci]=`${own.passed}/${own.total-own.skipped} passed`;else if(own.failed)subs[JS.ci]=`${own.failed} failing`;
 const checkNote=!own.total?'no checks yet':`${own.passed}/${own.total-own.skipped} checks passed${own.skipped?` · ${own.skipped} skipped`:''}`;
 const {tones:subTones,titles:stationTitles}=readinessStations(pr,subs);
 const lc=localChecks(last,pr);
 // The Launch that opened the PR is its first repair, so its stations stay lit after it ends. Without its record the
 // journey before the PR is the Research tab's, and Repair and Commit light up here only for a later repair.
 const from=launchedFrom(pr),repushed=(lapsCache.get(pr.id)?.data?.laps?.length||0)>1,before=from&&!last&&!repushed?JS.push:0;
 if(before)for(let i=0;i<before;i++)stationTitles[i]=`Before its PR, #${from.number} was researched and launched in the Research tab. Repair and Commit light up here if the PR needs a repair.`;
 // The replay shows the PR before the repair up to where it looped back, then what the repair changed, then the PR total now.
 const sized=last?.prSize?.[pr.id],wt=worktree?.diff,saved=last?.prResults?.find(x=>x.prId===pr.id)?.repairDiff,repairDiff=(saved?.additions||saved?.deletions?saved:null)||(run?.status==='running'&&(wt?.additions||wt?.deletions)?wt:null);
 // Checks and hooks Warp Speed has no record of ran outside it, by another agent or in a terminal, so Live leaves them out.
 const locals=onHead(localRecord(pr)?.run)?localLanes(last,pr).filter(l=>l.word!=='no record'):[];
 const sizes=sized&&(repairDiff||saved?.mergedBase)?{before:{...sized,label:'before repair'},repair:repairDiff?{additions:repairDiff.additions,deletions:repairDiff.deletions,label:'this repair'}:null}:null;
 const base={num:`#${pr.number}`,epic:pr.epic||null,title:pr.title,marks:[],note:'',layers:0,at:local?.lastActivityAt||pr.updatedAt,diff:prTotalDiff(pr),sizes,subs,subTones,stationTitles,islands:{...prIslands(pr),[JS.issue]:[...issueLanes(pr),...relatedLane(pr)],[JS.local]:[...proofLanes(onHead(last)?last:null,pr),...locals.filter(l=>!HOOK_LANES.has(l.id)),...hookLanes(locals,pr,JS.local)],[JS.commit]:[...gateLanes(pr,JS.commit),...commitLanes(pr),...hookLanes(locals,pr,JS.commit)],[JS.push]:[...gateLanes(pr,JS.push),...hookLanes(locals,pr,JS.push),...prLanes(pr)],[JS.queue]:[...gateLanes(pr,JS.queue),...queueLanes(pr),...testingLane(pr)]},draft:Boolean(pr.isDraft),before};
 const handoff=handoffLane(pr,base.islands,own);if(handoff)base.islands[JS.queue]=[handoff,...base.islands[JS.queue]];
 // Approval keeps its verdict (changes requested, approved by) as its label; its lanes hold the threads and reviews behind it.
 for(const [i,cats] of Object.entries(base.islands))if(cats?.length&&!(Number(i)===JS.queue&&subs[i])&&!(Number(i)===JS.e2e&&subs[i]==='not needed')){subs[i]=laneCaption(cats);const t=laneTone(cats);if(t)subTones[i]=t;else delete subTones[i];}
 // Sets still failed from an earlier head keep E2E red: nothing newer says they pass.
 if(e2eFailedEarlier(base.islands[JS.e2e]))subTones[JS.e2e]='fail';
 // Leaving draft happens once, as an event on the line: when it happened, or that the PR is still a draft.
 const exit=draftExit(pr);
 base.skips=[JS.ready];base.draftEvent=exit.state==='never'?'opened ready':exit.state==='draft'?'still a draft':exit.at?`left draft ${tlWhen(exit.at)}`:pr.isDraft?'still a draft':'out of draft';
 // An Advisor-style gate reports its specialists; its workflow's other jobs are plumbing around them.
 const gate=readyRows(pr).find(x=>x.kind==='gate'&&STATION_OF(x)===JS.review),spec=gateRun(pr,gate||{})?.specialists,blocking=gate?.tally?.blocking||0;
 if(spec?.total&&subTones[JS.review]==='pass')subs[JS.review]=`${spec.passed}/${spec.total} specialists passed`;
 // Its blocker check fails because specialists found blockers, so the caption counts findings, as Readiness does, not failed jobs.
 if(blocking>0&&subs[JS.review]){subs[JS.review]=`${blocking} blocking ${blocking===1?'finding':'findings'}`;subTones[JS.review]='fail';}
 // No code findings, but E2E coverage it leaves unresolved keeps it red; the count is areas, not tests.
 else if(gate?.tally?.e2e>0&&!blocking&&gate.state==='failed'){subs[JS.review]=`no findings · ${plural(gate.tally.e2e,'E2E ask')} unresolved`;subTones[JS.review]='fail';}
 /* While CI, Images or the Advisor still run on this head, E2E and Approval have not been reached on it: their results
    describe earlier heads, so the stations keep their plain subtitles, a failure on an earlier head included. E2E that
    ran on this head and an approval stay. */
 const ahead=own.pending>0||(base.islands[JS.images]||[]).some(c=>c.state==='run')||readyRows(pr).some(x=>STATION_OF(x)===JS.review&&x.id!=='human'&&['running','pending'].includes(x.state));
 if(ahead&&!pr.isDraft){
  if(!(base.islands[JS.e2e]||[]).some(c=>!c.stale&&['pass','fail','run'].includes(c.state))){delete subs[JS.e2e];delete subTones[JS.e2e];}
  if(subTones[JS.queue]!=='pass'){delete subs[JS.queue];delete subTones[JS.queue];}
 }
 if(pr.state==='CLOSED'&&!landed(pr)&&run?.status!=='running')return {...base,station:JS.push,status:'closed',tone:'muted',caption:'Closed without merging.',detail:pr.closedAt?`Closed ${relative(pr.closedAt)}. Confirmed by GitHub.`:'Closed on GitHub.',subs:{},subTones:{},stationTitles:{},islands:null,note:'closed',fresh:false};
 if(landed(pr)||s.merged)return {...base,station:JS.main,status:'merged',tone:'emerald',caption:`Landed on ${pr.baseRefName||'main'}.`,detail:pr.state==='MERGED'?`Merged ${relative(pr.mergedAt)}. Confirmed by GitHub.`:creditNote(pr),marks:['good'],note:'merged',layers:1,fresh:false};
 if(run?.status==='running'){
  // A Goal round resumed on the head it last pushed is repairing again, not watching that push's checks.
  // Commands the agent runs before its first edit of the round read the failure; they are not local tests of a change.
  const ps=run.progress||[],turn=ps.findLastIndex(p=>/^Round \d+ of \d+: /.test(String(p.text||''))),edited=ps.slice(turn+1).some(p=>p.stage==='repair');
  const now=ps.at(-1)?.stage,stage=now==='checks'&&!edited?'review':now||(run.agentStartedAt?'review':'prepare'),sent=runPushedPR(run,pr)&&!(run.goal?.state==='working'&&run.goal.rounds?.at(-1)?.head===pr.headRefOid);
  const map={prepare:trouble,review:trouble,repair:JS.change,checks:JS.local,delivery:JS.push};
  const reading={[JS.push]:'reading the conflict',[JS.ci]:'reading CI failures',[JS.images]:'reading image failures',[JS.rabbit]:'reading CodeRabbit feedback',[JS.review]:'reading review feedback',[JS.e2e]:'reading E2E failures'}[trouble];
  const verbs={prepare:'preparing',review:reading,repair:'repairing',checks:'testing locally',delivery:'pushing'};
  let caption='';for(const l of [...(prRunActivity(run,pr)?.logs||[])].reverse().slice(0,40)){if(l.stage&&l.stage!==stage)break;if((caption=humanStep(l.text,pr)))break;}
  const diff=liveDiff(pr,worktree,{repairing:stage==='repair',repaired:(run.progress||[]).some(p=>p.stage==='repair')});
  const station=sent?JS.ci:map[stage]??trouble,loop=sent||station<trouble?trouble:null;
  const runSubs={...subs,...(sent&&{[JS.push]:'pushed'})};
  // A Goal waiting on GitHub is at the station it waits for, not at local checks: the agent is paused, nothing runs locally.
  const waiting=run.goal?.state==='waiting'&&run.goal.waitingFor;
  if(waiting){const w=waiting.replace('what ready for review starts','CodeRabbit'),named=ownChecks(pr).find(c=>c.name&&w.includes(c.name)),at=/E2E/i.test(w)||named&&hostedStation(named)==='e2e'?JS.e2e:named&&hostedStation(named)==='images'?JS.images:/CodeRabbit|ready for review starts/i.test(w)?JS.rabbit:/Advisor|gate/i.test(w)?JS.review:/image/i.test(w)?JS.images:/conflict/i.test(w)?JS.push:JS.ci;
   const busy=at===JS.e2e&&/Waiting for the dispatched E2E on/.test(w)?{subs:{...runSubs,[JS.e2e]:'running'},subTones:{...base.subTones,[JS.e2e]:'run'}}:{subs:runSubs};
   // A failure the Goal traced outside this PR is a wait on what the Goal polls, not on the agent's last note, which ages.
   const outside=/outside this PR/i.test(w),on=outside&&(/#(\d+)/.exec(w)?.[0]||/Waiting for E2E on (\S+) to pass/.exec(w)?.[1]||'main');
   if(outside)return {...base,...busy,diff,station:at,loop:null,status:`waiting on ${on}`,tone:'topaz',upstream:true,caption:`${w}.`,detail:`Round ${roundCount(prStarts(pr))||1} · this Repair's round ${run.goal.round} of ${run.goal.max}.`,note:checkNote,at:run.lastActivityAt||run.startedAt,fresh:true};
   return {...base,...busy,diff,station:at,loop:null,status:'waiting on GitHub',tone:'amethyst',caption:`${w}.`,detail:`Round ${roundCount(prStarts(pr))||1} · this Repair's round ${run.goal.round} of ${run.goal.max}.`,note:checkNote,at:run.lastActivityAt||run.startedAt,fresh:true};}
  /* Warp Speed reviewing or retesting the agent's commit before it pushes is a step of the commit, on this machine: the
     orb is at Commit, the same place the timeline draws it, not at the hosted gate whose finding the round repairs. */
  const last=run.progress?.at(-1),pre=!sent&&WARPSPEED_PREPUSH.test(String(last?.text||''))?last:null;
  if(pre){const ahead=o=>Object.fromEntries(Object.entries(o||{}).filter(([k])=>Number(k)<=JS.commit));
   return {...base,subs:ahead(runSubs),subTones:ahead(base.subTones),stationTitles:ahead(base.stationTitles),islands:ahead(base.islands),draftEvent:'',diff,station:JS.commit,loop:null,round:pr.headRefOid,status:'checking before push',tone:'amethyst',caption:String(pre.text).replace(/ on this machine against [^ ]+ review-gate rules/,'').replace(/\.$/,''),detail:`Started ${relative(pre.at)}`,note:checkNote,at:run.lastActivityAt||run.startedAt,fresh:true};}
  if(sent)return {...base,subs:runSubs,diff,station,loop,status:'watching GitHub CI',tone:'amethyst',caption:checks.pending?`Waiting on ${plural(checks.pending,'GitHub check')}`:own.failed?`${plural(own.failed,'GitHub check')} failing`:checks.failed?gateCaption(pr):'GitHub checks done',detail:caption,note:checkNote,at:run.lastActivityAt||run.startedAt,fresh:true};
  // A new round has not run past the orb yet: what the stations ahead showed was the last round's, which the timeline keeps.
  const ahead=station<trouble,keep=o=>ahead?Object.fromEntries(Object.entries(o||{}).filter(([k])=>Number(k)<=station)):o;
  return {...base,subs:keep(runSubs),subTones:keep(base.subTones),stationTitles:keep(base.stationTitles),islands:keep(base.islands),draftEvent:ahead?'':base.draftEvent,diff,station,loop:ahead?null:loop,...(ahead&&{round:pr.headRefOid}),status:verbs[stage]||stage,tone:station===trouble&&trouble!==JS.change?'ruby':'amethyst',caption:stage==='checks'&&lc.current?`${caption||'Running local checks'} · ${lc.failed?`${lc.failed} of ${plural(lc.total,'local check')} failing`:`${lc.total} of ${plural(lc.total,'local check')} passed`}`:caption||STAGE_SENTENCE[stage]||`${ACTIONS[runAction(run)]?.label||'Warp Speed'} run · ${stage} stage`,detail:`Started ${relative(run.startedAt)}`,note:checkNote,at:run.lastActivityAt||run.startedAt,fresh:true};
 }
 const since=local?`No local changes in ${folder} for ${duration(local.lastActivityAt)}.`:`Observed on GitHub ${relative(pr.observedAt)}.`;
 const finished=run&&!pushed?` ${lastRunLine(run,pr)}`:'';
 const fresh=Boolean(local&&Date.now()-Date.parse(local.lastActivityAt)<LIVE_FRESH);
 const lap=pushed?{loop:trouble}:{};
 if(keptLocal(last,pr,worktree)){
  const ahead=worktree?.ahead>0?` · ${plural(worktree.ahead,'commit')} saved locally`:'';
  // The chip names what holds the saved fix back, the same words as the PR row's next step.
  const held=currentAgentNext(pr)&&currentAgentNext(pr).next!=='retry-repair'?nextAction(pr):null;
  return {...base,station:JS.local,loop:trouble>JS.local?trouble:null,status:held?held.label.toLowerCase():'fixed locally, not pushed',tone:'ruby',caption:`Fixed locally, not pushed${ahead}.${currentAgentNext(pr)&&currentAgentNext(pr).next!=='retry-repair'?` Next: ${nextAction(pr).label}.`:''}`,detail:`Last ${ACTIONS[runAction(last)]?.label||'Warp Speed'} run ${relative(last.finishedAt||last.lastActivityAt)} stopped before pushing.${runReason(last,pr)||' Retry Repair to push.'}`,marks:['bad'],note:'not pushed',fresh};
 }
 // Uncommitted edits left after a run are not a step of the PR: with nothing running and nothing unpushed, the orb
 // follows GitHub. A local commit not yet pushed, or a run still changing files, keeps it at Repair.
 if(local&&(local.ahead>0||local.dirty>0&&fresh)){
  const parts=[local.ahead>0&&plural(local.ahead,'unpushed commit'),local.dirty>0&&plural(local.dirty,'changed file')].filter(Boolean).join(' and ');
  const block=runBlock(run),judged=!fresh&&currentAgentNext(pr)&&nextAction(pr);
  if(judged)return {...base,diff:liveDiff(pr,local,{repairing:true}),station:JS.change,loop:trouble,status:judged.label.toLowerCase(),tone:judged.owner==='You'?'ruby':'amethyst',caption:`${judged.label} · ${parts} saved locally, not pushed.`,detail:judged.detail,marks:['bad'],note:parts,fresh};
  if(block)return {...base,diff:liveDiff(pr,local,{repairing:true}),station:JS.change,loop:trouble,status:block.access?'blocked · GitHub access':'blocked',tone:'ruby',caption:`${block.access?'Blocked on GitHub access':`Blocked · next: ${nextAction(pr).label}`} · ${parts} saved locally, not pushed.`,detail:`Last ${ACTIONS[runAction(run)]?.label||'Warp Speed'} run ${relative(run.finishedAt||run.lastActivityAt)} stopped before pushing. ${block.access?'Fix GitHub access, then Retry Repair.':'Nothing was pushed.'}${runReason(run,pr)}`,marks:['bad'],note:block.access?'access':'blocked',fresh};
  return {...base,diff:liveDiff(pr,local,{repairing:true}),station:JS.change,loop:trouble,status:fresh?'changing locally':'saved locally',tone:'amethyst',caption:`${fresh?'Local changes':'Saved locally, not pushed'}: ${parts}.`,detail:`Latest commit "${local.subject}" ${relative(local.committedAt)} in ${folder}.${finished}`,marks:Array(Math.min(6,local.ahead||1)).fill('work'),note:parts,fresh};
 }
 const approvals=headNow(pr);
 if(approvals?.reviewApproval)return {...base,station:JS.queue,status:approvals.verdict.text,tone:'topaz',caption:'The code-owner review checks are waiting for the owning teams to approve.',detail:since+finished,marks:[],note:'Human approval required',fresh};
 // A blocking readiness step that names its own fix (for example GitHub's stale pull ref) explains the failures below it.
 const ready=nextAction(pr),readyNow=ready.fromReadiness&&currentReadiness(pr);
 if(readyNow?.state==='blocked'){
  const gate=readyNow.gate||'',station=gate==='findings'&&journeyTrouble(pr)==='rabbit'?JS.rabbit:JS[READINESS_STATION[gate]||(gate.startsWith('gate:')?'review':gate.startsWith('checks:')?'ci':'push')];
  // Waiting on another PR or issue: the headline names it, the line beneath says which jobs and what happens next.
  if(ready.dependsOn){const link=n=>`<a href="https://github.com/${esc(pr.repo)}/issues/${n}" target="_blank" rel="noopener noreferrer">#${n}</a>`;
   return {...base,station,status:`waiting on ${ready.dependsOn.map(n=>'#'+n).join(', ')}`,tone:'amethyst',caption:`${ready.label}.`,captionHtml:`Waiting on ${ready.dependsOn.map(link).join(', ')}`,detail:ready.detail,waiting:true,marks:[],note:checkNote,fresh};}
  // A gate red on E2E it recommends while that E2E runs: the orb is at E2E, and the gate stays red behind it.
  if(readyNow.coverage&&ready.owner==='CI')return {...base,station:JS.e2e,status:ready.label.toLowerCase(),tone:'amethyst',caption:`${ready.label}. ${ready.detail}`,detail:since+finished,note:checkNote,fresh};
  // A review not yet asked for is a step to take, not a failure.
  if(ready.rabbitAsk)return {...base,station,status:ready.label.toLowerCase(),tone:'topaz',caption:'Repair asks CodeRabbit to review this head, then settles what it finds.',detail:since+finished,marks:[],note:checkNote,fresh};
  // CI a maintainer has to let run is waiting, not failing, unless a check that did run failed.
  if(ready.approval&&!checks.failed)return {...base,station:JS.ci,status:'awaits approval',tone:'topaz',approval:true,caption:`${ready.label}. ${ready.detail}`,detail:since+finished,marks:[],note:checkNote,fresh};
  return {...base,station,status:ready.label.toLowerCase(),tone:'ruby',caption:(m=>m?failLine(m[1],ready.detail):`${ready.label}. ${ready.detail}`)(/^(.+?)(?: setup)? failed$/.exec(ready.label)),detail:since+finished,marks:['bad'],note:checkNote,fresh};
 }
 if(pr.mergeable==='CONFLICTING')return {...base,station:JS.push,status:'merge conflict',tone:'ruby',caption:currentAgentNext(pr)?.outcome==='local'?'Merge conflict on GitHub. The last Repair resolved it locally, not pushed yet.':'Merge conflict with the base branch.',detail:since+finished,marks:['bad'],note:'conflict',fresh};
 if(checks.approvalRequired){const n=nextAction(pr);return {...base,station:JS.ci,status:'awaits approval',tone:'topaz',approval:true,caption:`CI is waiting for a maintainer to approve the workflow runs.${n.owner==='You'?` Next: ${n.label}.`:''}`,detail:since,note:checkNote,fresh};}
 // Failures come before checks still running, the same order as the PR row's next step: a failure is already final.
 if(checks.failed){
  const gates=(checks.linkedFailed||[]).map(n=>({name:n.split(/\s+(?:PR\s+)?#\d/)[0],url:''}));
  const failing=[...failingChecks(pr),...gates],short=siblingLabels(failing.map(c=>c.name)),label=c=>short.get(c.name)||c.name,named=failing.length?nameList(failing.map(label)):'';
  const shown=failing.length>2?failing.slice(0,1):failing,more=failing.length>2?` and ${failing.length-1} more`:'';
  const still=checks.pending?`, ${checks.pending} still running`:'',at=[JS.images,JS.e2e].includes(trouble)?trouble:JS.ci,where=JOURNEY_STATIONS[at][1];
  const what=failing.length===1?label(failing[0]):plural(failing.length||checks.failed,'failed check');
  const captionHtml=failing.length?`${esc(where)} failed - ${failing.length===1?(c=>c.url?`<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer" title="${esc(c.name)}">${esc(label(c))}</a>`:esc(label(c)))(failing[0]):esc(what)}${esc(still)}.`:'';
  return {...base,...lap,station:at,status:failing.length===1?`${failing[0].name} failed`:`${checks.failed} failing`,tone:'ruby',caption:failLine(where,`${what}${still}`),captionHtml,detail:since+finished,marks:Array(Math.min(6,checks.failed)).fill('bad'),note:checkNote,fresh};
 }
 if(checks.pending)return (at=>({...base,...lap,station:at,status:at===JS.e2e?'E2E running':at===JS.images?'Images building':'CI running',tone:'amethyst',caption:own.pending?`${own.pending} of ${own.total-own.skipped} checks still running on the pushed head.`:`${checks.pending} of ${checks.total-checks.skipped} checks still running on the pushed head.`,detail:since+finished,note:checkNote,fresh}))(own.pending?imagesTrouble(pr,JS.ci,['running','pending']):JS.ci);
 if(gate?.state==='failed')return {...base,...lap,station:JS.review,status:`${JOURNEY_STATIONS[JS.review][1]} failed`,tone:'ruby',caption:failLine(JOURNEY_STATIONS[JS.review][1],subs[JS.review]||'blocking findings'),detail:since,marks:['bad'],note:checkNote,fresh};
 if(pr.isDraft){
  const noCi=!checks.total;
  return {...base,...lap,subs:{...subs,[JS.review]:gate?.tally?.e2e>0?subs[JS.review]:'mark ready first'},station:noCi?JS.push:JS.ci,status:pr.draftExitAuto&&!noCi?'draft · Warp Speed takes it out':'draft · mark ready',tone:'amethyst',caption:noCi?'Draft PR with no CI yet. Mark it ready for review when the work is done; some projects start CI only then.':pr.draftExitAuto?'All green. Warp Speed takes it out of draft within a few minutes.':'All green. Mark it ready for review.',detail:since+finished,marks:['good'],note:noCi?'':checkNote,fresh};
 }
 // A failed E2E on this head is not qualified, so the PR stays at E2E however its review stands.
 const e2eRow=readyRows(pr).find(r=>r.id==='dispatch');
 if(e2eRow?.state==='failed'){const jobs=/^\d+ failed$/.test(subs[JS.e2e]||'')?`${subs[JS.e2e]} jobs`:'its jobs failed',next=nextAction(pr);
  return {...base,...lap,station:JS.e2e,status:'E2E failed',tone:'ruby',caption:failLine('E2E',jobs,next.label),detail:since+finished,marks:['bad'],note:checkNote,fresh};}
 if(readyNow?.state==='review-running'){const rows=readyRows(pr),dispatch=rows.find(r=>r.id==='dispatch')?.state,e2e=['running','pending'].includes(dispatch)&&!rows.some(r=>STATION_OF(r)===JS.review&&['running','pending'].includes(r.state));
  // A pending dispatch row means the selected E2E have not started on this head, not that they are running.
  return {...base,...lap,station:e2e?JS.e2e:JS.review,status:e2e?(dispatch==='running'?'E2E running':'E2E not started'):'review gates running',tone:'amethyst',caption:`CI is green. ${ready.detail}`,detail:since+finished,note:checkNote,fresh};}
 // The PR tab's rule decides whether a change request is answered, so both tabs agree.
 const review=reviewDisposition(pr);
 if(review==='addressed'){const who=reviewActivity(pr).filter(r=>r.state==='CHANGES_REQUESTED'&&!r.bot).map(r=>r.login);return {...base,loop:JS.queue,station:JS.queue,status:'awaiting re-review',tone:'amethyst',caption:`Fixes pushed on the current head and checks are green. Waiting for ${who.length?nameList([...new Set(who)]):'the reviewer'} to re-review.`,detail:since,marks:['good'],fresh};}
 if(review!=='none'){const n=nextAction(pr);return {...base,station:JS.queue,status:'changes requested',tone:'ruby',caption:review==='unknown'?`Changes were requested on an earlier commit. Nothing has checked the newer commits against them yet. Next: ${n.label}.`:`A reviewer requested changes. Next: ${n.label}.`,detail:since+finished,marks:['bad'],note:checkNote,fresh};}
 if(pr.reviewDecision==='APPROVED')return {...base,...lap,station:JS.queue,status:'approved',tone:'emerald',caption:'Approved. Repository gates still apply before landing.',detail:since+finished,marks:['good'],fresh};
 const reviewers=requestedReviewers(pr),judged=nextAction(pr);
 if(judged.fromRun&&judged.owner==='Maintainer')return {...base,...lap,station:JS.queue,status:judged.label.toLowerCase(),tone:'amethyst',caption:`${judged.label}. ${judged.detail}`,detail:since+finished,marks:['good'],fresh};
 return {...base,...lap,station:JS.queue,status:reviewers.length?`awaiting ${nameList(reviewers)}`:'awaiting review',tone:'amethyst',caption:`Waiting for ${reviewers.length?`review from ${nameList(reviewers)}`:'maintainer review'}.`,detail:since+finished,marks:['good'],fresh};
}
/* "Last Repair 4m ago: nothing pushed." when the run's result for this PR is known (runOutcome), else the run's status. */
// While a run is working on a PR, that run is the next step; the advice it will replace is not shown.
const RUN_VERBS={repair:'Repairing',goal:'Pursuing goal',autopilot:'On autopilot',chain:'Working the chain',explain:'Explaining',status:'Fetching status',learn:'Learning',review:'Reviewing',deep:'Deep reviewing',fix:'Preparing a local repair'};
/* Shepherd carries every open PR it watches: its repairs, reruns and review asks are its own, so a step is yours only
   when it hands the PR to you, the same rule the Needs you count reads. */
function shepherdNext(pr,n){
 const e=state.monitor?.on!==false&&pr.state==='OPEN'&&!pr.watch&&state.monitor?.prs?.[pr.id];
 if(!e||e.done)return n;
 if(needsYou(pr))return {...n,owner:'You',label:n.owner==='You'?n.label:'Needs your action',detail:e.reason||n.detail};
 if(e.retryAt)return {...n,owner:'Warp Speed',label:'Repair waiting for retry',detail:`${e.reason||n.detail} ${e.hold||''} Eligible again: ${new Date(e.retryAt).toLocaleString()}.`,action:null};
 if(n.owner!=='You'&&n.action!=='request-review')return n;
 const who=shepherdOwner(pr),wait=e.state==='waiting',name={maintainer:'Maintainer',reviewers:'Reviewers'}[who]||'Others';
 return {...n,action:null,shepherd:true,owner:wait?name:'warpspeed',label:wait?`Shepherd waits on ${name.toLowerCase()}`:'Shepherd carries it',detail:e.reason||n.detail};
}
function prNext(pr){
 if(!renderReads)return readPRNext(pr);
 const next=renderReads.prNext||=new WeakMap();
 if(!next.has(pr))next.set(pr,readPRNext(pr));
 return next.get(pr);
}
function readPRNext(pr){
 if(pr.state==='OPEN'&&pr.watch)return watchReport(pr);
 const run=pr.state==='OPEN'&&runsForPR(pr).find(r=>r.status==='running');
 if(!run)return shepherdNext(pr,nextAction(pr));
 const stage=run.progress?.at(-1)?.stage,pushed=runPushedPR(run,pr);
 return {owner:'warpspeed',running:true,verb:`${RUN_VERBS[runAction(run)]||'Working'} · ${elapsed(run.startedAt)}`,label:pushed?'Pushed · watching GitHub CI':RUN_STAGE_NOW[stage]||'Preparing the checkout',detail:`${STAGE_SENTENCE[stage]||'Preparing the checkout and project guidance'}. Started ${relative(run.startedAt)}.`,action:null};
}
// A running write run has pushed once GitHub's head for the PR differs from the head it started on.
const runPushedPR=(run,pr)=>Boolean(run.permissions?.publish&&run.prHeads?.[pr.id]&&pr.headRefOid&&run.prHeads[pr.id]!==pr.headRefOid);
// The stations still running, by the name the refresh endpoint reads; a finished station's results do not change.
const JL_LIVE_KEYS={[JS.ci]:'ci',[JS.images]:'images',[JS.rabbit]:'rabbit',[JS.review]:'review',[JS.e2e]:'e2e'};
const jlActiveStations=e=>Object.entries(JL_LIVE_KEYS).filter(([i])=>Number(i)===e.frame?.station||(e.frame?.islands?.[i]||[]).some(c=>c.state==='run')).map(([,k])=>k);
const jlRefreshedText=at=>at?`Refreshed ${relative(at)}`:'Not refreshed yet';
// Refresh re-reads the PR and its running stations; Record plays the current head only.
function jlReplayButton(entry){
 if(!entry||entry.issue)return '';
 const rec=journeyRecording(),at=entry.pr.readiness?.at||'',busy=jlRefreshing.has(entry.pr.id);
 const replay=`<div class="jl-menu jl-refresh"><small class="jl-refreshed" data-at="${esc(at)}">${busy?'Refreshing…':jlRefreshedText(at)}</small><button type="button" class="jl-replay ${busy?'spinning':''}" data-do="jlRefresh" ${busy?'disabled':''} title="Fetches the latest for the stations still running. Finished stations do not change.">${icon('refresh')}<span>Refresh</span></button></div>`;
 const record=rec?`<div class="jl-menu"><button type="button" class="jl-replay jl-record on" data-do="jlRecord" title="Stop and save the recording"><i class="jl-rec-dot"></i><span>Stop <time>${rec.clock}</time></span></button></div>`
  :`<div class="jl-menu"><button type="button" class="jl-replay jl-record" data-do="jlRecord" data-n="1" title="Records this card while it replays, then saves a video. The browser asks to share this tab.">${'<i class="jl-rec-dot"></i>'}<span>Record</span></button></div>`;
 const ctx=contextButton(runsForPR(entry.pr).find(hasContext),'jl-replay');
 return `<div class="jl-acts">${ctx?`<div class="jl-menu">${ctx}</div>`:''}${replay}${record}</div>`;
}
const jlRefreshing=new Set();
setInterval(()=>document.querySelectorAll('.jl-refreshed[data-at]').forEach(el=>{if(el.dataset.at)el.textContent=jlRefreshedText(el.dataset.at);}),30000);
function jlRefresh(){
 const e=(jlLiveNow()||[]).find(x=>x.pr.id===jl.livePr);if(!e||jlRefreshing.has(e.pr.id))return;
 stationsRefresh(e.pr.id,jlActiveStations(e));
}
function stationsRefresh(id,stations){
 if(jlRefreshing.has(id))return;jlRefreshing.add(id);jlRecUi();loadLiveActivity(true);
 api(`/api/prs/${id}/readiness?stations=${stations.join(',')}`).then(({pr:fresh,readiness})=>{const i=state.prs.findIndex(p=>p.id===id);if(i>=0)state.prs[i]=fresh;evidenceCache.set(id,fresh.evidence||{});readinessCache.set(id,readiness);})
  .catch(err=>toast(err.message,'error')).finally(()=>{jlRefreshing.delete(id);render();jlRecUi();});
}
/* Replays the timeline from round 1 to the last: each round gets an equal slot, so a long idle round does not drag,
   and with more rounds every slot shortens to keep the whole sweep within TL_PLAY_MAX. */
const TL_PLAY_ROUND=2200,TL_PLAY_MAX=14000;
// It changes the card in place rather than rebuilding it, so it runs alongside the stations replay.
const tlCard=id=>[...document.querySelectorAll('#journey-live .jl-tl[data-tl-id]')].find(el=>el.dataset.tlId===id);
function tlFit(el,on){el.classList.toggle('playing',on);const plot=el.querySelector('.jl-tl-plot'),view=el.querySelector('.jl-tl-view');
 if(plot)plot.style.width=`${(on?1:tlZoomOf(el.dataset.tlId))*100}%`;if(!on)el.querySelectorAll('.reached').forEach(r=>r.classList.remove('reached'));if(view&&!on)tlMount();}
function jlTimelinePlay(id){
 cancelAnimationFrame(jlTimelinePlay.raf);jl.tlPlay={id,start:performance.now()};
 const tick=now=>{const el=tlCard(id);if(!el||jl.tlPlay?.id!==id){jl.tlPlay=null;return;}
  if(!el.classList.contains('playing'))tlFit(el,true);
  const spans=JSON.parse(el.dataset.play||'[]'),n=Math.max(1,spans.length),slot=Math.min(TL_PLAY_ROUND,TL_PLAY_MAX/n),t=(now-jl.tlPlay.start)/slot;
  if(t>=n){jl.tlPlay=null;tlFit(el,false);return;}
  const [a,b]=spans[Math.floor(t)]||[0,100],at=a+(b-a)*(t-Math.floor(t));el.style.setProperty('--tl-play',`${at}%`);
  el.querySelectorAll('[data-at]').forEach(r=>r.classList.toggle('reached',Number(r.dataset.at)<=at+.01));
  jlTimelinePlay.raf=requestAnimationFrame(tick);};
 jlTimelinePlay.raf=requestAnimationFrame(tick);
}
function jlPlayCommits(n){journeyApply(true,{from:0,history:n>1?n:false});}
// From the top of the page (app bar, project header and tabs) down to the bottom of the journey card.
function jlRecBounds(){
 const card=document.getElementById('journey-live')?.getBoundingClientRect();if(!card)return null;
 const top=document.body.getBoundingClientRect().top;
 return {left:0,width:innerWidth,top,bottom:card.bottom,height:card.bottom-top};
}
let jlRecTick=0;
function jlRecUi(){
 clearInterval(jlRecTick);const rec=journeyRecording();
 const paint=()=>{const acts=document.querySelector('#journey-live .jl-acts');const e=(jlLiveNow()||[]).find(x=>x.pr.id===jl.livePr);if(acts&&e)acts.outerHTML=jlReplayButton(e);};
 paint();if(rec)jlRecTick=setInterval(paint,1000);
}
const COMMIT_CI={SUCCESS:['pass','CI passed'],FAILURE:['fail','CI failed'],ERROR:['fail','CI errored'],PENDING:['run','CI running'],EXPECTED:['run','CI waiting']};
/* Churn on the selected PR over the last day: how many pushes, what CI made of them, and how many of those heads the
   Advisor and dispatched E2E got to. Read on demand, five minutes at a time. */
const lapsCache=new Map();
/* Where a PR stands on leaving draft: still a draft, left it on the current head, left it before the current head was
   pushed (a later repair), or never was one. Unknown until the PR's draft events load. */
function draftExit(pr){
 if(pr.isDraft)return {state:'draft'};
 const d=lapsCache.get(pr.id)?.data;if(!d?.draft)return {state:'unknown'};
 const out=(d.draft.events||[]).filter(e=>!e.draft).map(e=>e.at).sort().at(-1);
 if(!out)return {state:'never'};
 const at=d.laps?.find(l=>l.oid===pr.headRefOid)?.at;
 return {state:at&&at>out?'earlier':'exited',at:out};
}
/* The timeline reads GitHub's history and the stations read the PR's stored readiness. When the head's history has a
   result that finished after that readiness was read, the stations re-read it once, so the two do not disagree. */
const stationSynced=new Map();
function tlSyncStations(id,data){
 const pr=state.prs.find(p=>p.id===id),head=pr&&(data?.laps||[]).find(l=>l.oid===pr.headRefOid);if(!head||pr.state!=='OPEN')return;
 const ends=Object.values(head.spans||{}).flat().filter(s=>s?.to).map(s=>Date.parse(s.to)).filter(Number.isFinite),newest=Math.max(0,...ends);
 if(!newest||newest<=(Date.parse(pr.readiness?.at||0)||0))return;
 const key=`${pr.headRefOid}:${newest}`;if(stationSynced.get(id)===key||!pageReads())return;stationSynced.set(id,key);
 stationsRefresh(id,['ci','images','review','rabbit','e2e']);
}
// The push history is read again when the head moves, a check on it settles or fails, or an agent starts a round, so a
// round never starts on a failure the timeline does not show yet.
const lapsKey=pr=>{const c=pr.statusCheckRollup||[],done=c.filter(x=>x.status==='COMPLETED'||x.state&&x.state!=='PENDING').length,bad=c.filter(x=>/FAIL|ERROR|TIMED_OUT/.test(x.conclusion||x.state||'')).length;
 const threads=pr.readinessFacts?.threads;
 return `${pr.headRefOid}:${pr.state}:${c.length}:${done}:${bad}:${pr.issue?0:prStarts(pr,null).length}:${threads?`${threads.unresolved}/${threads.rabbit}`:''}:${headSignature(pr)}`;};
/* Below the timeline: each repair round's failures (failed checks, CodeRabbit and the review gate), new, caused by the
   last fix, or back from an earlier round. Play steps through the rounds in place, so it shows whether repairs converge. */
const findingsCache=new Map(),FR_STEP=1400;
// A CodeRabbit thread opened or resolved on an unchanged head moves no check, so when GitHub's open count differs from the
// station's, the station is read again once for that count.
function rabbitResync(pr,data){const now=rabbitNow(pr);if(!now||!Number.isFinite(data?.rabbitOpen)||data.rabbitOpen===now.failed)return;
 const key=`${pr.headRefOid}:rabbit:${data.rabbitOpen}`;if(stationSynced.get(pr.id)===key||!pageReads())return;stationSynced.set(pr.id,key);stationsRefresh(pr.id,['rabbit','review']);}
function findingsFor(pr){
 const c=findingsCache.get(pr.id),key=lapsKey(pr);
 if(!c?.loading&&(!c||c.head!==key&&pageReads())){
  findingsCache.set(pr.id,{...c,loading:true});
  api(`/api/prs/${pr.id}/findings`).then(data=>{findingsCache.set(pr.id,{data,head:key,at:Date.now()});rabbitResync(pr,data);renderSoon();},()=>findingsCache.set(pr.id,{...c,loading:false,head:key,at:Date.now()}));
 }
 return c?.data||null;
}
const FR_KINDS=[['new','New problem'],['last','Caused by the last fix'],['again','Came back']];
/* The chart's rounds, with the head's CodeRabbit column read as it stands now, as the station and the timeline's latest
   round read it. When a later round worked the head without pushing, the head's push keeps what it found and the
   current state is a column of its own. */
const frKey=f=>`${f.source}:${f.title}`;
const FR_STATION={CodeRabbit:'rabbit','PR Advisor':'advisor',CI:'ci',Images:'images',E2E:'e2e'};
function frRounds(pr){
 const rs=findingsFor(pr)?.rounds||[],i=rs.findLastIndex(r=>r.oid===pr.headRefOid),hs=i>=0?headNow(pr):null;
 if(!hs)return rs;
 // The head's column holds what its stations fail on now: a station that passed since drops its findings, and one that
 // fails with none listed yet still counts.
 const head=rs[i],st=hs.stations,seen=new Set(rs.slice(0,i).flatMap(r=>r.findings.map(frKey))),had=new Map(head.findings.map(f=>[frKey(f),f.kind]));
 const kind=f=>({...f,kind:seen.has(frKey(f))?'again':had.get(frKey(f))||'new'});
 const rabbit=st.rabbit.state==='failed'?(rabbitNow(pr)?.items||[]).map(t=>kind({source:'CodeRabbit',title:t.title,path:t.path||'',line:t.line||null,url:t.url||''})):[];
 const kept=head.findings.filter(f=>f.source!=='CodeRabbit'&&st[FR_STATION[f.source]]?.state==='failed');
 const missing=['ci','images','e2e','advisor','rabbit'].filter(k=>st[k].state==='failed'&&![...kept,...rabbit].some(f=>FR_STATION[f.source]===k)).map(k=>kind({source:HEAD_NAMES[k],title:`${HEAD_NAMES[k]} failed on this head`,path:'',line:null,url:''}));
 const reviews=hs.blockers.map(b=>kind({source:'Reviews',title:b.reason?`${b.text}: ${b.reason}`:b.text,path:'',line:null,url:''}));
 const findings=[...kept,...rabbit,...missing,...reviews],v=hs.verdict.kind;
 const cur={...head,findings,state:findings.length?'failed':st.rabbit.state==='unreviewed'?'unreviewed':v==='run'?'running':head.state==='incomplete'&&st.advisor.state!=='passed'?'incomplete':'passed'};
 if(cur.state===head.state&&findings.length===head.findings.length&&findings.every(f=>had.has(frKey(f))))return rs;
 const later=!state.prs.find(p=>p.id===pr.id)?.issue&&roundCount(prStarts(pr,null))>frRound(pr,head);
 return later?[...rs.slice(0,i+1),{...cur,now:true,at:new Date().toISOString()}]:[...rs.slice(0,i),cur,...rs.slice(i+1)];
}
function frTrend(rs){
 const done=rs.filter(r=>r.state!=='running'),last=done.at(-1);if(!last)return '';
 if(last.state==='passed')return 'Cleared: nothing failed in the latest round.';
 if(last.state==='unreviewed')return 'Checks passed in the latest round. CodeRabbit has not reviewed it yet.';
 const back=last.findings.filter(f=>f.kind==='again');
 if(back.length)return `${plural(back.length,'failure')} in the latest round ${back.length===1?'is one':'are ones'} an earlier round already had.`;
 const recent=done.slice(-3).flatMap(r=>r.findings);
 if(done.length>=3&&recent.length&&recent.filter(f=>f.kind==='last').length/recent.length>=.5)return 'Most recent failures are about what the last fix added: each fix is causing the next failures.';
 const n=done.slice(-3).map(r=>r.findings.length);
 return n.length>=2&&n.every((v,i)=>!i||v<=n[i-1])&&n.at(-1)<n[0]?'Failures are shrinking round by round.':'';
}
// The repair round a push belongs to, numbered as the timeline numbers them: 0 for a push before Warp Speed's first round.
const frRound=(pr,r)=>roundCount(prStarts(pr,null).filter(x=>x.a<=Date.parse(r.at)));
const frName=(pr,r)=>{const n=frRound(pr,r);return n?`Round ${n}`:'Outside Warp Speed';};
function frDetail(pr,r){
 const state={passed:'nothing failed',failed:plural(r.findings.length,'failure'),incomplete:'a PR Advisor reviewer crashed',running:'checks still running',unreviewed:'CodeRabbit has not reviewed it'}[r.state]||r.state;
 return `<header><strong>${frName(pr,r)} · ${esc(r.oid.slice(0,7))}</strong><small>pushed ${tlClock(Date.parse(r.at))}${r.late?' (GitHub delivered it late)':''} · ${state}</small>${r.advisor?.url?`<a href="${esc(r.advisor.url)}" target="_blank" rel="noopener noreferrer">PR Advisor run${r.advisor.attempt>1?` (attempt ${r.advisor.attempt})`:''} ${icon('external')}</a>`:''}</header>
  ${r.findings.length?`<ul>${r.findings.map(f=>`<li class="k-${f.kind}"><span class="fr-kind">${esc(FR_KINDS.find(k=>k[0]===f.kind)?.[1]||f.kind)}</span><b class="fr-src">${esc(f.source)}${f.interest?` · ${esc(f.interest.replace(/-/g,' '))} reviewer`:''}</b> ${f.url?`<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.title)}</a>`:esc(f.title)}${f.path?` <code>${esc(f.path.split('/').pop())}${f.line?`:${f.line}`:''}</code>`:''}</li>`).join('')}</ul>`:`<p>${r.state==='passed'?'Every check, CodeRabbit and the PR Advisor passed on this push.':r.state==='running'?'Checks are still running on this push.':r.state==='unreviewed'?'Its checks passed, but CodeRabbit has not reviewed this push yet.':'Nothing failed, but a PR Advisor reviewer crashed before finishing.'}</p>`}`;
}
function roundFindingsStrip(pr){
 const rs=frRounds(pr);if(!rs.some(r=>r.findings.length))return '';
 const max=Math.max(1,...rs.map(r=>r.findings.length)),at=rs.length-1,trend=frTrend(rs);
 return `<div class="fr" data-fr="${esc(pr.id)}">
  <header class="fr-head"><strong>${icon('alert')}Failures by repair round</strong><small class="fr-sources">CI, Images, E2E, CodeRabbit, PR Advisor and reviews</small><span class="fr-key">${FR_KINDS.map(([k,w])=>`<span class="k-${k}">${esc(w)}</span>`).join('')}</span>
   <button type="button" class="jl-tl-game" data-do="frPlay" data-id="${esc(pr.id)}" data-shot-hide>${icon('play')}Play</button></header>
  ${trend?`<p class="fr-trend">${esc(trend)}</p>`:''}
  <div class="fr-cols" style="--n:${rs.length}">${rs.map((r,i)=>{const srcs=[...new Set(r.findings.map(f=>f.source))].join(', ');return `<button type="button" class="fr-col state-${r.state} ${i===at?'on':''}" data-do="frPick" data-id="${esc(pr.id)}" data-i="${i}" title="${esc(`${frName(pr,r)}, ${r.oid.slice(0,7)}: ${r.findings.length?`${plural(r.findings.length,'failure')} (${srcs})`:r.state==='passed'?'nothing failed':r.state}`)}">
   <span class="fr-stack" style="--h:${(r.findings.length/max).toFixed(3)}">${FR_KINDS.map(([k])=>{const n=r.findings.filter(f=>f.kind===k).length;return n?`<i class="k-${k}" style="flex:${n}"></i>`:'';}).join('')}</span>
   <b>${r.findings.length||(r.state==='passed'?icon('check'):'·')}</b><small>${esc(frName(pr,r).replace('Round ','R'))}</small></button>`;}).join('')}</div>
  <div class="fr-detail">${frDetail(pr,rs[at])}</div>
 </div>`;
}
const usd=v=>v==null?'unpriced':`$${v<10?v.toFixed(2):Math.round(v)}`;
function frShow(id,i,ahead=false){
 const box=[...document.querySelectorAll('.fr[data-fr]')].find(el=>el.dataset.fr===id),r=frRounds(state.prs.find(p=>p.id===id)||{id})[i];if(!box||!r)return;
 box.querySelectorAll('.fr-col').forEach((c,j)=>{c.classList.toggle('on',j===i);c.classList.toggle('ahead',ahead&&j>i);});
 const pr=state.prs.find(p=>p.id===id);if(pr)box.querySelector('.fr-detail').innerHTML=frDetail(pr,r);
}
function frPlay(id){
 clearTimeout(frPlay.t);const n=frRounds(state.prs.find(p=>p.id===id)||{id}).length;if(!n)return;
 const step=i=>{frShow(id,i,true);if(i<n-1)frPlay.t=setTimeout(()=>step(i+1),FR_STEP);else frPlay.t=setTimeout(()=>frShow(id,i),FR_STEP);};
 step(0);
}
function lapsFor(pr){
 const c=lapsCache.get(pr.id),key=lapsKey(pr);
 if(readsFor(pr)&&!c?.loading&&(!c||c.head!==key&&pageReads())){
  lapsCache.set(pr.id,{...c,loading:true});
  api(`/api/prs/${pr.id}/laps`).then(data=>{lapsCache.set(pr.id,{data,head:key,at:Date.now()});renderSoon();tlSyncStations(pr.id,data);},()=>lapsCache.set(pr.id,{...c,loading:false,head:key,at:Date.now()}));
 }
 return c?.data||null;
}
/* Who moved the branch: pushes ending in your own commit, pushes ending in a teammate's, and merges that brought the base
   branch in (by anyone, GitHub's update-branch bot included). A push is credited to the author of the commit it ends at. */
/* E2E counts pushes, not runs: a push passed only when every E2E job the PR needs passed on it. */
function e2eNow(x){
 const tag=(tone,t)=>`<em class="tone-${tone}">${t}</em>`;
 if(!x)return `${tag('none','not run')}`;
 const of=x.total?`<span>${x.passed} of ${x.total} tests passed</span>`:'';
 return x.verdict==='passed'?`${tag('pass','passed')}<span>all ${x.total} jobs</span>`:x.verdict==='failed'?`${tag('fail','failed')}${of}`:x.verdict==='running'?`${tag('run','running')}${of}`:`${tag('none','partly run')}${of}`;
}
function e2eDay(e){
 const p=e.push||{},tag=(tone,t)=>`<em class="tone-${tone}">${t}</em>`,ran=(p.passed||0)+(p.failed||0)+(p.running||0)+(p.partial||0);
 if(!ran)return '<span>not run</span>';
 const need=e.required?.length&&!p.passed?`<span title="${esc(`All ${e.required.length} jobs must pass:\n${e.required.join('\n')}`)}">· never all passed</span>`:'';
 return [p.passed&&tag('pass',`${p.passed} passed`),p.failed&&tag('fail',`${p.failed} failed`),p.running&&tag('run',`${p.running} running`),p.partial&&`<span>${p.partial} partly run</span>`,need].filter(Boolean).join(' ');
}
function churnSplit(laps,me){
 const mine=l=>!l.merge&&me&&l.by?.toLowerCase()===me.toLowerCase(),mates=laps.filter(l=>!l.merge&&!mine(l)),main=laps.filter(l=>l.merge);
 const who=list=>[...list.reduce((m,l)=>m.set(l.by||'unknown',(m.get(l.by||'unknown')||0)+1),new Map())].map(([k,v])=>`${k} ${v}`).join(', ');
 return [`<span>${laps.filter(mine).length} yours</span>`,
  `<span title="${esc(who(mates))}">${mates.length} from ${mates.length===1?'a teammate':'teammates'}${mates.length?` (${esc([...new Set(mates.map(l=>l.by||'unknown'))].join(', '))})`:''}</span>`,
  `<span title="${esc(who(main))}">${main.length} merged in main</span>`].join(' · ');
}
/* Agent timeline: one row per push against one clock. A row holds the agent's repair and every station's runs while that
   push was the head, so idle stretches, when neither an agent nor GitHub worked, line up across rows. */
const TL_ROWS=[[JS.change,'agent'],[JS.ci,'ci'],[JS.images,'images'],[JS.review,'advisor'],[JS.ready,'ready'],[JS.rabbit,'rabbit'],[JS.e2e,'e2e']];
const tlGroup=t=>t==='wait'||t==='wrap'?t:'work';
const tlFill=s=>s.fill>0?`<i class="jl-tl-fill" style="width:${+s.fill.toFixed(1)}%"></i>`:'';
const TL_TONE={passed:'pass',failed:'fail',running:'run',resolved:'resolved',partial:'warn'},TL_WORD={wrap:'wrapped up after the push',pass:'passed',fail:'failed',run:'running',resolved:'resolved',warn:'partly run',none:'no result',agent:'worked',wait:'paused',draft:'draft',ready:'ready'};
const tlDur=ms=>{if(!(ms>0))return '0m';const m=Math.round(ms/6e4);return m<60?`${Math.max(1,m)}m`:`${Math.floor(m/60)}h${m%60?` ${m%60}m`:''}`;};
const tlClock=t=>new Date(t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
// A moment on another day carries its date, so a PR running past a day does not read yesterday's time as today's.
const tlWhen=t=>new Date(t).toDateString()===new Date().toDateString()?tlClock(t):`${new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'})}, ${tlClock(t)}`;
function tlUnion(list){const out=[];for(const [a,b] of [...list].sort((x,y)=>x[0]-y[0])){const c=out.at(-1);if(c&&a<=c[1])c[1]=Math.max(c[1],b);else out.push([a,b]);}return out;}
// What a turn that changed no code did, from its messages: it dispatched E2E, reran failed jobs, or only read the checks.
function noCodeWork(ps){const t=ps.map(p=>String(p.text||''));
 return t.some(x=>/^Dispatched \[?E2E/.test(x))?{label:'dispatch E2E',station:JS.e2e,noCode:true,icon:'play'}:t.some(x=>/\bRer[au]n (?:the )?failed jobs\b/i.test(x))?{label:'rerun E2E',station:JS.e2e,noCode:true,icon:'refresh'}:{label:'read checks',station:JS.ci,noCode:true,icon:'search'};}
// A Goal's agent works, then pauses while Warp Speed waits on GitHub at no model cost, then resumes for the next round.
function tlAgent(pr,now){
 return runsForPR(pr).filter(r=>r.kind==='command'&&r.startedAt).flatMap(r=>{
  if(r.issueTask==='implement')return tlStages(r,now);
  const end=r.status==='running'?now:Date.parse(r.finishedAt||r.lastActivityAt)||now,out=[];let from=Date.parse(r.startedAt);
  for(const p of r.progress||[]){const t=Date.parse(p.at),text=String(p.text||'');if(!Number.isFinite(t))continue;
   // A Goal that starts by waiting for running checks has no agent work before its wait.
   // Warp Speed's own steps after a turn (rerunning failed jobs, leaving draft) are waits too, not agent work.
   if(from!=null&&/The agent is paused|so the agent starts once they finish|Waiting for the rerun\.|so Warp Speed took the PR out of draft/.test(text)){if(t>from)out.push({a:from,b:t,wait:false,r});out.push({a:t,b:null,wait:true,r});from=null;}
   else if(from==null&&/^Round \d+ of \d+: (?:resumed|started)|^The checks finished, so the agent starts now/.test(text)){out.at(-1).b=t;from=t;}}
  if(from!=null)out.push({a:from,b:end,wait:false,r});else if(out.at(-1)?.b==null)out.at(-1).b=end;
  // A turn whose stage markers never reached repair changed no code, so it is named for what it did.
  for(const s of out.filter(s=>!s.wait)){const ps=(r.progress||[]).filter(p=>{const t=Date.parse(p.at);return t>=s.a&&t<(s.b??end);});
   if(ps.length&&ps.every(p=>p.stage&&p.stage!=='repair'))Object.assign(s,noCodeWork(ps));}
  return out;});
}
// A launched issue's agent works locally, one stage after another, before its PR exists; the PR's timeline keeps that start.
// Zoom and the left edge, as a fraction of the day, survive re-renders per PR.
// The view shows the chosen hours back (3 by default) and 1 ahead, and follows now until it is zoomed or moved from the right edge.
const TL_SHOWN=3,TL_LANDED=2,tlAllRounds=new Set(),TL_ZOOM_MAX=48,TL_SPANS=[12,6,3,1],TL_DEFAULT_SPAN=36e5,TL_AHEAD=36e5,TL_AFTER=15*6e4,TL_LEAD=10*6e4,TL_IDLE_FOLD=30*6e4,tlView=new Map(),tlLanded=new Set();
let tlByRound=(()=>{try{return localStorage.getItem('warpspeed.tlByRound')==='1';}catch{return false;}})();
// The cat lives in the Game page style, and its Game mode plays the Rounds view as a course (cat-game.js).
let tlGame=(()=>{try{return localStorage.getItem('warpspeed.cat.game')==='1';}catch{return false;}})();
const gameOn=()=>tlGame&&pageStyle()==='game';
// The cat's menu under Play game: nap and sound. A click anywhere else or Esc closes it.
let catMenu=false;
const closeCatMenu=()=>{if(!catMenu)return;catMenu=false;journeyRerender();};
document.addEventListener('click',e=>{if(catMenu&&!e.target.closest?.('.jl-cat-pick'))closeCatMenu();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeCatMenu();});
const markGame=()=>document.documentElement.toggleAttribute('data-cat-game',gameOn());markGame();
// A landed PR opens on its whole life, start to landing; an open one on the last hour, following now.
const tlHome=id=>tlLanded.has(id)?{z:1,left:0,follow:true}:{span:TL_DEFAULT_SPAN,follow:true};
const tlAtEnd=v=>v.scrollLeft+v.clientWidth>=v.scrollWidth-4;
const tlZoomOf=id=>tlView.get(id)?.z||1;
function tlZoomTo(view,z,anchorX){
 const id=view.dataset.tl,plot=view.querySelector('.jl-tl-plot'),old=tlZoomOf(id);z=Math.max(1,Math.min(TL_ZOOM_MAX,z));if(z===old)return;
 const ax=anchorX??view.clientWidth/2,at=(view.scrollLeft+ax)/view.scrollWidth;
 plot.style.width=`${z*100}%`;view.scrollLeft=at*view.scrollWidth-ax;
 tlView.set(id,{z,left:view.scrollLeft/view.scrollWidth,follow:tlAtEnd(view)});
 clearTimeout(tlZoomTo.t);tlZoomTo.t=setTimeout(journeyRerender,160);
}
function tlMount(){for(const v of document.querySelectorAll('.jl-tl-view[data-tl]')){const s=tlView.get(v.dataset.tl);if(s)v.scrollLeft=s.follow?v.scrollWidth:s.left*v.scrollWidth;}
 // The Rounds grid opens on the latest round and stays where it was scrolled back to.
 // A round added since the view was scrolled back is news: the view moves to it.
 for(const v of document.querySelectorAll('.jl-rg-scroll[data-rg]')){const s=rgScroll.get(v.dataset.rg),fresh=!s||s.cols!==v.dataset.cols;if(fresh)rgScroll.delete(v.dataset.rg);v.scrollLeft=fresh?v.scrollWidth:s.left;}}
const rgScroll=new Map();
document.addEventListener('scroll',e=>{const v=e.target;if(v instanceof Element&&v.matches('.jl-rg-scroll[data-rg]')){if(v.scrollLeft+v.clientWidth>=v.scrollWidth-4)rgScroll.delete(v.dataset.rg);else rgScroll.set(v.dataset.rg,{left:v.scrollLeft,cols:v.dataset.cols});}},true);
// The grid moves through time three ways: a wheel or trackpad over it, a drag, and the arrow keys. A wheel that has no
// further to go in the grid scrolls the page as usual.
document.addEventListener('wheel',e=>{const v=e.target.closest?.('.jl-rg-scroll[data-rg]');if(!v||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return;
 const max=v.scrollWidth-v.clientWidth;if(max<=0||(e.deltaY<0&&v.scrollLeft<=0)||(e.deltaY>0&&v.scrollLeft>=max-1))return;e.preventDefault();v.scrollLeft+=e.deltaY;},{passive:false});
document.addEventListener('pointerdown',e=>{const v=e.target.closest?.('.jl-rg-scroll[data-rg]');if(!v||e.button!==0||e.target.closest('a,button')||v.scrollWidth<=v.clientWidth)return;
 const x0=e.clientX,left=v.scrollLeft;let moved=false;
 const move=m=>{const dx=m.clientX-x0;if(!moved&&Math.abs(dx)<4)return;moved=true;v.classList.add('grabbing');v.scrollLeft=left-dx;};
 const up=()=>{v.classList.remove('grabbing');removeEventListener('pointermove',move);removeEventListener('pointerup',up);if(moved)addEventListener('click',c=>{c.preventDefault();c.stopPropagation();},{capture:true,once:true});};
 addEventListener('pointermove',move);addEventListener('pointerup',up);});
document.addEventListener('keydown',e=>{const v=e.target.closest?.('.jl-rg-scroll[data-rg]');if(!v||e.metaKey||e.ctrlKey||e.altKey)return;
 const col=v.querySelector('.jl-rg-round')?.offsetWidth||120,d={ArrowLeft:-col,ArrowRight:col,Home:-v.scrollWidth,End:v.scrollWidth}[e.key];if(d==null)return;e.preventDefault();v.scrollBy({left:d,behavior:'smooth'});});
// Time moves the view along with now; a drag in progress or a hidden page waits for the next minute.
setInterval(()=>{if(document.hidden||document.querySelector('.jl-tl-view.grabbing'))return;if([...document.querySelectorAll('.jl-tl-view[data-tl]')].some(v=>tlView.get(v.dataset.tl)?.follow))journeyRerender();},60000);
// A click outside a timeline puts every timeline back where it opens (see tlHome). Capture runs before a click
// handler can rerender the target away.
document.addEventListener('click',e=>{if(e.composedPath().some(n=>n instanceof Element&&n.matches('.jl-tl')))return;let moved=false;
 for(const [id,v] of tlView){const home=tlHome(id);if(v.span!==home.span||!v.follow||(home.z&&v.z!==home.z)){tlView.set(id,home);moved=true;}}if(moved)journeyRerender();},true);
document.addEventListener('scroll',e=>{const v=e.target;if(!(v instanceof Element&&v.matches('.jl-tl-view[data-tl]')))return;const follow=tlAtEnd(v),prev=tlView.get(v.dataset.tl);
 tlView.set(v.dataset.tl,{z:tlZoomOf(v.dataset.tl),left:v.scrollLeft/v.scrollWidth,follow,...(follow&&prev?.span?{span:prev.span}:{})});},true);
// The wheel zooms around the pointer; a sideways swipe moves along the day, and a double-click fits it again.
document.addEventListener('wheel',e=>{const v=e.target.closest?.('.jl-tl-view[data-tl]');if(!v||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
 const z=tlZoomOf(v.dataset.tl);if(e.deltaY>0?z<=1:z>=TL_ZOOM_MAX)return;
 e.preventDefault();tlZoomTo(v,tlZoomOf(v.dataset.tl)*Math.exp(-e.deltaY*(e.ctrlKey&&!e.metaKey?0.01:0.002)),e.clientX-v.getBoundingClientRect().left);},{passive:false});
document.addEventListener('dblclick',e=>{const v=e.target.closest?.('.jl-tl-view[data-tl]');if(v)tlZoomTo(v,1);});
document.addEventListener('pointerdown',e=>{const v=e.target.closest?.('.jl-tl-view.zoomed');if(!v||e.button!==0)return;
 const x0=e.clientX,l0=v.scrollLeft;let moved=false;
 const move=m=>{if(!moved&&Math.abs(m.clientX-x0)<4)return;moved=true;v.classList.add('grabbing');v.scrollLeft=l0-(m.clientX-x0);};
 // A drag that ends on a bar pans the timeline; it does not open the bar's link.
 const up=()=>{v.classList.remove('grabbing');if(moved)addEventListener('click',c=>{c.preventDefault();c.stopPropagation();},{capture:true,once:true});removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);};
 addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up);});
document.addEventListener('keydown',e=>{const v=e.target.closest?.('.jl-tl-view[data-tl]');if(!v||e.metaKey||e.ctrlKey||e.altKey)return;
 const z=tlZoomOf(v.dataset.tl),pan={ArrowLeft:-1,ArrowRight:1}[e.key];
 if(e.key==='+'||e.key==='=')tlZoomTo(v,z*1.5);else if(e.key==='-'||e.key==='_')tlZoomTo(v,z/1.5);else if(e.key==='0')tlZoomTo(v,1);
 else if(pan)v.scrollBy({left:pan*v.clientWidth*(e.shiftKey?.8:.2),behavior:'smooth'});else return;
 e.preventDefault();});
function tlStages(run,now){
 const end=run.status==='running'?now:Date.parse(run.finishedAt||run.lastActivityAt)||now,out=[];
 const add=(stage,t)=>{const last=out.at(-1);if(last?.stage===stage)return;if(last)last.b=t;const [station,label]=ISSUE_STAGE[stage]||ISSUE_STAGE.review;out.push({a:t,b:null,stage,station,label,wait:false,r:run});};
 add('prepare',Date.parse(run.startedAt));
 // After its push a Launch waits on checks like a Goal does: the stage bar ends at the pause and the next round's resume
 // opens a new one, so the commit diamond closes the bar instead of sitting inside it.
 for(const p of run.progress||[]){const t=Date.parse(p.at),text=String(p.text||''),last=out.at(-1);if(!Number.isFinite(t))continue;
  if(!last?.wait&&TURN_PAUSE.test(text)){if(last)last.b=t;out.push({a:t,b:null,wait:true,r:run});continue;}
  if(last?.wait){if(!/^Round \d+ of \d+: (?:resumed|started)|^The checks finished, so the agent starts now/.test(text))continue;last.b=t;}
  if(p.stage)add(p.stage,t);}
 if(out.length&&out.at(-1).b==null)out.at(-1).b=out.at(-1).wait||run.status!=='running'?end:null;
 // A turn after a wait that never reached repair changed no code: one bar named for what it did, not stage bars of a repair.
 const turns=[[]];for(const s of out){if(s.wait){if(turns.at(-1).length)turns.push([]);}else turns.at(-1).push(s);}
 return turns.filter(t=>t.length).flatMap((segs,i)=>{
  if(!i||segs.some(s=>s.stage==='repair'))return segs;
  const a=segs[0].a,b=segs.at(-1).b,ps=(run.progress||[]).filter(p=>{const x=Date.parse(p.at);return x>=a&&x<(b??end);});
  return [{a,b,wait:false,r:run,...noCodeWork(ps)}];}).concat(out.filter(s=>s.wait)).sort((x,y)=>x.a-y.a);
}
// No purple: the timeline itself sits on a purple wash.
const TL_AGENT_HUES=[208,184,28,330,46,196];
const TL_GOAL_END={rfr:['pass','Ready for review'],draft:['wait','Waited at draft'],blocked:['wait','Stopped'],cap:['wait','Round limit'],budget:['wait','Round budget'],stuck:['wait','Same failure again'],local:['wait','Saved, not pushed'],merged:['pass','Merged'],closed:['wait','Closed']};
// A round ends passed or failed; what the Goal does next is said beside it, not as the round's result.
const PASSED_END=new Set(['rfr','merged','draft']);
function goalEndBox(end){
 if(PASSED_END.has(end.kind))return ['pass','Passed'];
 if(end.kind==='closed')return ['wait','Closed'];
 // The spending limit stopped the run; raising it or a new run carries on, nothing in the PR failed.
 if(end.kind==='spend')return ['wait','Spend limit'];
 // Outwaiting a gate only a maintainer opens (a Prow tide, a held check) is not the round failing.
 if(end.kind==='blocked'&&/^Waiting for .+ for more than /.test(end.reason||''))return ['wait','Wait timed out'];
 // Blocked on someone else (approving fork workflows, /ok to test, a review) is the PR waiting, not failing.
 if(end.kind==='blocked'&&['maintainer','reviewer'].includes(end.owner))return ['wait',end.owner==='reviewer'?'Waiting on review':'Waiting on maintainer'];
 return ['fail','Failed'];
}
const STOP_OWNER={you:'Next: you',maintainer:'Next: someone else',reviewer:'Next: a reviewer'};
const jlTimelineLoading=()=>`<section class="jl-tl loading" aria-busy="true" aria-label="Agent timeline"><header class="jl-tl-head"><strong>${icon('clock')}Agent Timeline</strong><small>Loading timeline…</small></header>
 <div class="jl-tl-skel">${[0,1,2].map(i=>`<i style="--i:${i}"></i>`).join('')}</div></section>`;
// Self-improve and its apply runs study a landed PR and change Warp Speed, not the PR, so they are not its rounds.
const prWork=r=>!sideRun(r)&&!['self-improve','self-apply'].includes(r.intent);
// Every round an agent started or resumed on a PR, oldest first: the timeline's rows and the caption's round number.
/* A round is a repair attempt. A turn that has not reached repair and pushed nothing (dispatching E2E, asking for a
   review, reading checks) stays in the round it serves, whether it still runs or ended, so a round number never opens
   and then disappears: it appears once the agent starts repairing. */
const TURN_PAUSE=/The agent is paused|so the agent starts once they finish|Waiting for the rerun\.|so Warp Speed took the PR out of draft/;
function noCodeTurn(r,a,b,laps=[]){const ps=(r.progress||[]).filter(p=>{const t=Date.parse(p.at);return t>=a&&t<b;});
 const pushed=laps.some(l=>{const t=Date.parse(l.at);return t>=a&&t<b;});
 // Warp Speed's own push note counts too: GitHub's push history is read only for the last hours.
 return !pushed&&!ps.some(p=>p.stage==='repair'||/^Warp Speed pushed [0-9a-f]{7,40} to /.test(String(p.text||'')));}
// Hooks that are running now, not ones a message recalls from an earlier push.
const HOOKS_RUN=/\b(?:is|are|now) running (?:the )?(?:installed |required )?(?:repository |commit |push |publication )?hooks?\b|\bcommit hooks? (?:have passed|are (?:now |still )?running)|\bguarded push is (?:still )?running|pushing it with the repository's hooks/i;
const HOOKS_FAIL=/\b(?:validation|hooks?|push) failed\b|failed before transport/i;
// Warp Speed's own checks on the agent's commit before it pushes: its local review or its rerun of the tests CI failed.
const WARPSPEED_PREPUSH=/^Warp Speed is (?:reviewing the agent's commit|rerunning the \d+ test files? CI failed)/;
// The stretch of a turn spent in commit and push hooks: from the first message that says they are running to the push
// they let through, or to the message that says they failed. Warp Speed's checks before its push are drawn after them.
function tlHooks(run,a,b,pushTimes){
 const ps=(run.progress||[]).filter(p=>{const t=Date.parse(p.at);return p.kind!=='command'&&t>=a&&t<b;}),start=ps.find(p=>HOOKS_RUN.test(String(p.text||'')));
 if(!start)return null;const h=Date.parse(start.at),push=pushTimes.filter(t=>t>h&&t<=b+6e4).sort((x,y)=>x-y)[0];
 const pre=ps.find(p=>Date.parse(p.at)>h&&WARPSPEED_PREPUSH.test(String(p.text||''))),r=pre&&Date.parse(pre.at);
 if(r&&(push==null||r<push))return {a:h,b:r,review:{a:r,b:push!=null?Math.min(push,b):b}};
 if(push!=null)return {a:h,b:Math.min(push,b)};
 const fail=ps.find(p=>Date.parse(p.at)>h&&HOOKS_FAIL.test(String(p.text||'')));
 return fail?{a:h,b:Date.parse(fail.at),why:String(fail.text).replace(/\s+/g,' ').trim().split(/(?<=\.)\s+/).slice(0,2).join(' ').slice(0,260)}:{a:h,b};
}
// A run that has ended, interrupted ones included, owns no push after its last activity.
const runEnd=r=>r.status==='running'?Infinity:Date.parse(r.finishedAt||r.lastActivityAt||r.updatedAt)||Infinity;
function prStarts(pr,run){
 if(pr.issue||!renderReads)return calculatePRStarts(pr,run);
 const starts=renderReads.prStarts||=new WeakMap();
 if(!starts.has(pr))starts.set(pr,calculatePRStarts(pr,run));
 return starts.get(pr);
}
function calculatePRStarts(pr,run){
 const laps=pr.issue?[]:lapsCache.get(pr.id)?.data?.laps||[];
 const base=(pr.issue?[run]:runsForPR(pr).filter(r=>r.kind==='command'&&prWork(r)&&r.startedAt&&(r.agentStartedAt||r.status==='running'))).flatMap(r=>{
  const marks=(r.progress||[]).map(p=>[Date.parse(p.at),/^Round (\d+) of (\d+): (?:resumed|started)/.exec(String(p.text||''))]).filter(([t,m])=>m&&Number.isFinite(t)).sort((p,q)=>p[0]-q[0]);
  const turns=[[Date.parse(r.startedAt),1,marks[0]?.[1][2]],...marks.map(([t,m])=>[t,+m[1],m[2]])].filter(([t],i,a)=>Number.isFinite(t)&&(!i||a[i][1]!==a[i-1][1])),at=turns.map(([t])=>t);
  const until=runEnd(r),kept=turns.map(([a],i)=>pr.issue||i===0||!noCodeTurn(r,a,at[i+1]??until,laps));
  return turns.filter((t,i)=>kept[i]).map(([a,goal,of],i)=>({a,run:r,n:i+1,goal,of:+of||undefined}));}).sort((p,q)=>p.a-q.a);
 /* A run keeps its own row, but one that begins by watching checks it did not cause carries on the round before it: it
    takes no round number until it repairs or pushes. */
 if(!pr.issue)base.forEach((s,i)=>{if(i&&s.n===1&&noCodeTurn(s.run,s.a,base.find((x,j)=>j>i&&x.run===s.run)?.a??runEnd(s.run),laps))s.cont=true;});
 return pr.issue?base:[...base,...pushRounds(pr,base)].sort((p,q)=>p.a-q.a);
}
// How many repair rounds the PR has had: a run carrying on the round before it is not one.
const roundCount=starts=>starts.filter(s=>!s.cont).length;
/* A round is one repair, its push and the checks on that push. A run whose progress lost the notes where its turns
   started still pushed once a round, so a push 15 minutes or more after the last, with no round start between them,
   opens its own round, from when the checks on the push before it finished. */
const PUSH_ROUND_GAP=15*6e4;
function pushRounds(pr,starts){
 const laps=(lapsCache.get(pr.id)?.data?.laps||[]).map(l=>({l,t:Date.parse(l.at)})).filter(x=>Number.isFinite(x.t)).sort((p,q)=>p.t-q.t),out=[];
 for(let k=1;k<laps.length;k++){const prev=laps[k-1],cur=laps[k];if(cur.t-prev.t<PUSH_ROUND_GAP)continue;
  const owner=[...starts,...out].filter(s=>s.a<=prev.t).sort((p,q)=>q.a-p.a)[0];if(!owner||[...starts,...out].some(s=>s.a>prev.t&&s.a<=cur.t))continue;
  const ends=Object.values(prev.l.spans||{}).flat().filter(Boolean).map(s=>Date.parse(s.to)).filter(t=>Number.isFinite(t)&&t>prev.t&&t<cur.t);
  out.push({a:Math.min(ends.length?Math.max(...ends):prev.t+6e4,cur.t-6e4),run:owner.run,n:owner.n,inferred:true});}
 return out;
}
// Rounds on a head pushed before the window still draw: the head is the lap they work from.
function headLap(pr,d){
 if(!d||d.laps?.length||!prStarts(pr).length)return d;
 return {...d,laps:[{oid:pr.headRefOid||'',title:pr.title,at:d.since||new Date(prStarts(pr)[0].a).toISOString(),before:true}]};
}
/* CodeRabbit on the head as it stands now, from the same read as its station: the open CodeRabbit threads, each a
   failure, a minor one too where the project settles every finding or the base requires every conversation resolved,
   and advice otherwise; and whether it has reviewed this head at all. The timeline's latest round and the failures
   chart's last column read this, so the three views agree. */
function rabbitNow(pr){
 if(pr.issue||pr.readiness?.head!==pr.headRefOid)return null;
 const cr=readyRows(pr).find(r=>r.id==='coderabbit');if(!cr)return null;
 const n=cr.tally?.open||0,items=cr.items||[];
 if(cr.state==='failed')return {failed:n,advice:0,items,reviewed:true,state:'failed'};
 if(cr.state==='advisory')return {failed:0,advice:n,items:[],reviewed:true,state:'partial'};
 if(cr.state==='passed')return {failed:0,advice:0,items:[],reviewed:true,state:'passed'};
 return {failed:0,advice:0,items:[],reviewed:false,state:['running','pending'].includes(cr.state)?'running':null};
}
// The open head as its stations read it; every view of the head draws this and nothing else. See headState in readiness.js.
function headNow(pr){return pr&&!pr.issue&&pr.state==='OPEN'?headState({pr,rows:readyRows(pr),rabbit:rabbitNow(pr)}):null;}
// The head's push in the history takes the head's reading at every station; earlier pushes keep what they recorded.
function tlHeadLap(pr,l){
 const h=l.oid===pr.headRefOid?headNow(pr):null;if(!h)return l;
 const st=h.stations,stations={...l.stations},fails={...l.fails};
 for(const k of ['ci','images','e2e']){stations[k]=st[k].state;fails[k]=st[k].n;}
 stations.advisor=st.advisor.state;stations.rabbit=st.rabbit.state==='unreviewed'?null:st.rabbit.state;
 const reviewed=st.rabbit.state&&st.rabbit.state!=='unreviewed'&&st.rabbit.state!=='running';
 return {...l,hist:{rabbit:l.stations?.rabbit,findings:l.findings},stations,fails,findings:reviewed?st.rabbit.n:null,open:st.rabbit.n,advice:st.rabbit.advice};
}
function jlTimeline(pr,run=null){
 const d=pr.issue?(run?.startedAt?{laps:[{oid:'',title:pr.title,at:run.startedAt}],since:run.startedAt}:null):headLap(pr,lapsFor(pr));if(!d?.laps?.length)return !pr.issue&&lapsCache.get(pr.id)?.loading?jlTimelineLoading():'';
 // A landed PR's timeline ends where it landed: nothing runs on past it and the view stops following the clock.
 const endAt=!pr.issue&&landed(pr)?Date.parse(landedAt(pr)):NaN,done=Number.isFinite(endAt);
 // A push GitHub delivered late ran its checks after newer pushes, on a head already replaced: they belong to no round.
 const now=done?endAt:Date.now(),laps=d.laps.map(l=>l.late?{...l,stations:{},spans:{}}:tlHeadLap(pr,l)).sort((a,b)=>String(a.at).localeCompare(String(b.at))),name=k=>JOURNEY_STATIONS[TL_ROWS.find(r=>r[1]===k)[0]][1];
 const seg=(s,tone,extra={})=>{const a=Date.parse(s.from),b=s.to==null?now:Date.parse(s.to);return Number.isFinite(a)?{a,b:Math.max(a,b||a),open:s.to==null,tone:s.to==null?'run':tone,...(/^https:\/\/github\.com\//.test(s.url||'')&&{url:s.url}),...extra}:null;};
 // Each push's checks, gates and E2E, and where that push stopped: the first station that failed on it.
 // The head's dispatched E2E as the PR reads it now, for a push history read before its jobs were.
 const fails=pr.issue?[]:dispatchMembers(pr).filter(m=>['failed','blocked'].includes(m.state)),busyE2E=!pr.issue&&dispatchMembers(pr).some(m=>['running','pending'].includes(m.state));
 const e2eOf=l=>l.e2e?.verdict||l.stations?.e2e||(l.oid&&l.oid===pr.headRefOid?fails.length?'failed':busyE2E?'running':undefined:undefined);
 // A station still running on the head is already failed once one of its checks has, as its station says.
 const failing=new Set(pr.issue?[]:ownChecks(pr).filter(c=>['failed','blocked'].includes(checkState(c))).map(hostedStation));
 /* How much of a failed bar is red: on the head, the failed share of its station's lanes, counted as the station counts
    them (PR Advisor's reviewers without the verdict); on an earlier push, its failed checks out of those that ran. A
    failure with no count on record is a sliver. */
 const islands=pr.issue?{}:prIslands(pr),TL_AT={ci:JS.ci,images:JS.images,advisor:JS.review,rabbit:JS.rabbit,e2e:JS.e2e};
 const share=k=>{const cats=(islands[TL_AT[k]]||[]).filter(c=>!/:verdict$/.test(c.id||'')),t=cats.reduce((n,c)=>n+laneSize(c),0),n=laneCount(cats,'fail','failed');return n&&t?[n,t]:null;};
 const fillOf=(l,k,s)=>{const spans=l.spans?.[k]||[],mine=spans.some(x=>x.fail)?s.fail:s===spans.at(-1),head=l.oid===pr.headRefOid,now=head&&share(k);
  if(!mine||!now&&(k==='e2e'?e2eOf(l):l.stations?.[k])!=='failed'&&!(head&&failing.has(k)))return 0;
  const [n,t]=now||[l.fails?.[k],l.totals?.[k]];
  return n>0&&t>0?Math.min(100,n/t*100):1;};
 const hostedOf=l=>[...['ci','images','advisor','rabbit'].flatMap(k=>(l.spans?.[k]||[]).map(s=>seg(s,TL_TONE[l.stations?.[k]]||'none',{k,oid:l.oid,fill:fillOf(l,k,s)})).map(s=>s&&s.open&&l.oid===pr.headRefOid&&failing.has(k)?{...s,tone:'fail'}:s)),...(l.spans?.e2e||[]).map(s=>seg(s,s.to!=null&&'fail' in s?s.fail?'fail':'pass':TL_TONE[e2eOf(l)]||'none',{k:'e2e',oid:l.oid,label:s.suite?s.attempt>1?`E2E attempt ${s.attempt}`:'E2E suite':'E2E checks',...(s.tests&&{tests:s.tests}),fill:fillOf(l,'e2e',s)})).map(s=>s&&s.open&&e2eOf(l)==='failed'?{...s,tone:'fail'}:s)].filter(s=>s&&!(done&&s.a>=endAt)).map(s=>done&&s.b>endAt?{...s,b:endAt}:s);
 const stopOf=(l,segs)=>{const k=['ci','images','advisor','rabbit','e2e'].find(k=>(k==='e2e'?e2eOf(l):l.stations?.[k])==='failed'),at=k&&Math.max(...segs.filter(s=>s.k===k&&!s.open).map(s=>s.b));return k&&Number.isFinite(at)?{k,at,oid:l.oid,label:`${name(k)} failed`}:null;};
/* One row per repair round: a round starts when an agent starts or resumes on the PR and lasts until the next one. A run
    that ended before any agent started (a wait cut short, a Goal that only stopped) did no work and gets no row. Pushes
    are events in the round that made them, with the checks they started; work before the first round gets its own row. */
 const agent=pr.issue?tlStages(run,now):tlAgent(pr,now);
 const starts=prStarts(pr,run);
 // Start to finish: from the PR opening, or the Warp Speed run that opened it, to its landing. A landed PR shows all of it.
 const began=Math.min(Date.parse(pr.createdAt)||Infinity,starts[0]?.a??Infinity);
 const since=Math.min(Date.parse(d.since||0)||0,done&&Number.isFinite(began)?began:Infinity);
 const rounds=starts.map((s,i)=>({...s,no:Math.max(1,roundCount(starts.slice(0,i+1))),to:starts[i+1]?.a??now})).filter(s=>s.to>=since);
 const first=Math.min(...laps.map(l=>Date.parse(l.at)).filter(Number.isFinite),rounds[0]?.a??now);
 const rows=[...(!rounds.length||first<rounds[0].a?[{from:Math.max(first,since),to:rounds[0]?.a??now,round:null}]:[]),...rounds.map(s=>({from:s.a,to:s.to,round:s}))];
 // A push made after the round's run had ended came from outside Warp Speed: it and its checks start a row of their own.
 if(!pr.issue)for(const t of laps.map(l=>Date.parse(l.at)).filter(Number.isFinite).sort((a,b)=>a-b)){
  const i=rows.findIndex(r=>t>=r.from&&t<r.to),r=rows[i],run=r?.round?.run;
  if(run&&run.status!=='running'&&Date.parse(run.finishedAt)<t){rows.splice(i+1,0,{from:t,to:r.to,round:null,outside:true});r.to=t;}}
 for(const r of rows)Object.assign(r,{cells:Object.fromEntries(TL_ROWS.map(([,k])=>[k,[]])),pushes:[],stops:[]});
 const within=a=>rows.find(r=>a>=r.from&&a<r.to)||(a<rows[0].from?rows[0]:a>=rows.at(-1).to?rows.at(-1):null);
 for(const l of laps){const t=Date.parse(l.at),segs=hostedOf(l),stop=stopOf(l,segs);within(t)?.pushes.push({l,at:t});
  for(const s of segs)within(s.a)?.cells[s.k].push(s);if(stop)within(stop.at)?.stops.push(stop);}
 /* Each E2E failure in the round it happened: the head's latest attempt, and earlier attempts where the Goal read them
    (its resume names the failed E2E). One already drawn from the push history takes the more specific words. */
 const e2eStops=[];
 if(fails.length){const at=Math.max(...fails.map(m=>Date.parse(m.at)).filter(Number.isFinite)),n=Number(/attempts\/(\d+)/.exec(fails.find(m=>m.url)?.url||'')?.[1])||1;
  if(Number.isFinite(at))e2eStops.push({k:'e2e',at,oid:pr.headRefOid,label:n>1?'E2E rerun failed':'E2E failed',attempt:n,why:`${plural(fails.length,'failed job')}: ${fails.map(m=>m.name).join(', ')}`});}
 for(const r of pr.issue?[]:runsForPR(pr).filter(r=>r.kind==='command'))for(const p of r.progress||[]){const m=/^Round \d+ of \d+: (?:resumed|started) .*?The E2E dispatched for ([0-9a-f]{7,40}) failed: ?([^\n]*)/.exec(String(p.text||''));
  if(m&&Number.isFinite(Date.parse(p.at)))e2eStops.push({k:'e2e',at:Date.parse(p.at)-1,oid:m[1],label:'E2E failed',why:`Repair read it and resumed the agent. ${m[2].slice(0,240)}`});}
 for(const st of e2eStops.sort((a,b)=>a.at-b.at)){const near=rows.flatMap(r=>r.stops).find(o=>o.k==='e2e'&&Math.abs(o.at-st.at)<15*6e4);
  if(near)Object.assign(near,{label:st.label,why:st.why});else within(st.at)?.stops.push(st);}
 // An E2E failure on the head whose latest dispatch is now green was got past by a rerun: drawn, but no longer a failure.
 if(!pr.issue&&!fails.length&&!busyE2E&&dispatchMembers(pr).length)for(const r of rows)for(const st of r.stops)
  if(st.k==='e2e'&&st.oid&&pr.headRefOid?.startsWith(st.oid))Object.assign(st,{past:true,label:'E2E failed, rerun passed',why:`A rerun on the same commit passed. ${st.why||''}`.trim()});
 const liveStops=r=>r.stops.filter(st=>!st.past);
 /* The repair ends at the turn's last push; what the agent does after it (PR description, a status read) changes no code
    on the PR, so it is drawn apart as the wrap-up rather than as repair the checks have not seen. */
 const pushTimes=laps.map(l=>Date.parse(l.at)).filter(Number.isFinite);
 // An agent stretch that runs across a round boundary is drawn in each round it covers.
 const cuts=rows.slice(1).map(r=>r.from),pieces=agent.flatMap(s=>{const b=s.b??now,at=cuts.filter(c=>c>s.a&&c<b);if(!at.length)return [s];
  return [s.a,...at].map((a,i)=>({...s,a,b:i<at.length?at[i]:s.b}));});
 for(let s of pieces.filter(s=>(s.b??now)>=rows[0].from)){const r=within(s.a);if(!r)continue;
  const b=s.b??now,open=s.r.status==='running'&&s.b==null,hk=s.wait?null:tlHooks(s.r,s.a,b,pushTimes);
  // A run that ended before its agent started (GitHub unreachable, nothing to screen) did nothing to the PR.
  const none=!s.wait&&!s.r.agentStartedAt&&s.r.status!=='running'&&s.r.issueTask!=='implement';
  // A turn that pushed changed code, whatever its stage markers said.
  if(s.noCode&&pushTimes.some(t=>t>s.a&&t<=b))s={...s,label:undefined,station:undefined,noCode:false};
  const tone=s.wait?'wait':none?'warn':s.r.status==='failed'&&!hk?.why?'fail':'agent',seg={a:s.a,b,open,tone,run:s.r,...(none?{label:'not started'}:s.label?{label:s.label,station:s.station,noCode:s.noCode,icon:s.icon}:{})};
  // Commit and push hooks belong to the commit, not the repair: the repair bar stops where they start, and they run on to the push diamond.
  if(hk&&hk.a-s.a>=30000){const done=hk.b<b||!open;r.cells.agent.push({...seg,b:hk.a,open:false},{a:hk.a,b:hk.b,open:open&&!done,tone:hk.why?'fail':'hooks',run:s.r,label:'hooks',station:JS.commit,why:hk.why});
   if(hk.review){const live=open&&hk.review.b>=b;r.cells.agent.push({a:hk.review.a,b:hk.review.b,open:live,tone:'hooks',run:s.r,label:'local review',station:JS.commit});
    if(b-hk.review.b>=30000)r.cells.agent.push({a:hk.review.b,b,open,tone:'wrap',run:s.r,label:'wrap-up'});continue;}
   if(hk.why)r.hookFail={at:hk.b,why:hk.why};if(b-hk.b>=30000)r.cells.agent.push({a:hk.b,b,open,tone:'wrap',run:s.r,label:'wrap-up'});continue;}
  const last=tone==='agent'&&!s.label?Math.max(...pushTimes.filter(t=>t>s.a&&t<b)):-Infinity;
  if(b-last>=30000&&last-s.a>=30000)r.cells.agent.push({...seg,b:last,open:false},{a:last,b,open,tone:'wrap',run:s.r,label:'wrap-up'});
  else{const row=s.noCode&&TL_ROWS.find(([i])=>i===s.station)?.[1];(row&&r.cells[row]?r.cells[row]:r.cells.agent).push(seg);}}
 // Draft until the PR leaves draft, ready after, and back to draft if it is converted again.
 const ev=[...(d.draft?.events||[])].sort((a,b)=>a.at.localeCompare(b.at));let draft=ev.length?!ev[0].draft:Boolean(d.draft?.isDraft);
 const draftAt=t=>{let v=draft;for(const e of ev)if(Date.parse(e.at)<=t)v=e.draft;return v;};
 for(const r of rows){let a=r.from,v=draftAt(a);for(const e of ev){const t=Date.parse(e.at);if(t>r.from&&t<r.to){if(t>a)r.cells.ready.push({a,b:t,tone:v?'draft':'ready'});if(!e.draft)r.cells.ready.push({a:t,b:t,tone:'pass',point:true});a=t;v=e.draft;}}
  r.cells.ready.push({a,b:r.to,tone:v?'draft':'ready'});r.left=ev.find(e=>!e.draft&&Date.parse(e.at)>=r.from&&Date.parse(e.at)<r.to);}
 const all=rows.flatMap(r=>Object.entries(r.cells)),work=f=>tlUnion(all.flatMap(([k,c])=>c.filter(s=>!s.point&&f(k,s)).map(s=>[s.a,s.b])));
 const hosted=work(k=>!['agent','ready'].includes(k)),agentWork=work((k,s)=>k==='agent'&&s.tone!=='wait'),busy=tlUnion([...hosted,...agentWork]);
 const sum=l=>l.reduce((t,[a,b])=>t+b-a,0),idleIn=(a,b)=>{const out=[];let cur=a;for(const [x,y] of [...busy.filter(([x,y])=>y>a&&x<b),[b,b]]){if(Math.max(a,x)-cur>=10*6e4)out.push([cur,Math.max(a,x)]);cur=Math.max(cur,Math.min(b,y));}return out;};
 // Where each agent ended: its last round's row, unless it is still running.
 rows.forEach((r,i)=>{const run=r.round?.run;if(!run||run.status==='running'||rows[i+1]?.round?.run===run)return;const at=runEndAt(run);
  if(Number.isFinite(at))r.ended={at,label:runEndLabel(run),tone:run.goal?.end?.kind==='rfr'?'pass':'stop',why:run.goal?.end?.reason||run.prNext?.[pr.number]?.reason||''};});
 // A latest round that ended passed stops 15 minutes after its last activity, rather than running on as idle until
 // something new starts a round.
 const lastRow=rows.at(-1);
 if(lastRow?.round&&lastRow.ended?.tone==='pass'){const segs=Object.entries(lastRow.cells).filter(([k])=>k!=='ready').flatMap(([,c])=>c);
  if(!segs.some(s=>s.open)){const cap=Math.max(lastRow.ended.at,...segs.map(s=>s.b))+TL_AFTER;
   if(cap<lastRow.to){lastRow.to=cap;for(const s of lastRow.cells.ready)s.b=Math.min(s.b,cap);}}}
 for(const r of rows){r.end=Math.max(r.to,...Object.values(r.cells).flat().map(s=>s.b));r.idle=idleIn(r.from,r.to);}
 const idle=rows.flatMap(r=>r.idle);
 // Time each station took across the rounds shown: its runs' union, and the agent's working time for Repair.
 const stageTime=k=>sum(k==='agent'?agentWork:work(kk=>kk===k));
 // Self-improve and its apply runs come after landing: each is its own row past Land, kept out of repair, idle and rounds.
 if(done&&!pr.issue)rows.push(...runsForPR(pr).filter(r=>r.kind==='command'&&!prWork(r)&&r.startedAt).map(run=>{const a=Date.parse(run.startedAt),open=run.status==='running',b=Math.max(a,open?Date.now():Date.parse(run.finishedAt||run.lastActivityAt||run.startedAt)||a);
  return Number.isFinite(a)?{from:a,to:b,round:null,self:run,cells:{...Object.fromEntries(TL_ROWS.map(([,k])=>[k,[]])),agent:[{a,b,open,tone:open?'run':'agent',run,label:run.intent==='self-apply'?'apply fixes':'self-improve'}]},pushes:[],stops:[],idle:[],end:b}:null;}).filter(Boolean).sort((p,q)=>p.from-q.from));
 /* A repair says what it was for: what stood open when its round began (people's review comments, CodeRabbit, a station
    that failed in the round before, failing CI), and what the agent reported doing once its round ended. */
 const fixing=r=>{const i=rows.indexOf(r),prev=rows[i-1],from=prev?prev.from:r.from-864e5,bot=l=>/coderabbit/i.test(l||''),robot=l=>/\[bot\]$/.test(l||'');
  const self=String(pr.author?.login||'').toLowerCase(),rv=(pr.reviews||[]).filter(v=>{const t=Date.parse(v.submittedAt);return t>=from&&t<=r.from&&['CHANGES_REQUESTED','COMMENTED'].includes(v.state)&&!robot(v.author?.login)&&String(v.author?.login||'').toLowerCase()!==self;});
  const people=[...new Set(rv.filter(v=>!bot(v.author?.login)).map(v=>`@${v.author.login}`))],asked=rv.some(v=>v.state==='CHANGES_REQUESTED'&&!bot(v.author?.login));
  const last=prev?.pushes.at(-1);
  return [...new Set([...(people.length?[`review comments from ${people.join(', ')}${asked?' (changes requested)':''}`]:[]),...(rv.some(v=>bot(v.author?.login))?['CodeRabbit findings']:[]),
   ...(prev?prev.stops.map(st=>st.label):[]),...(last&&ciTone(last.l)==='fail'?[`failing CI on ${last.l.oid.slice(0,7)}`]:[])])].join('; ');};
 const reported=(r,s)=>{if(!s.run?.report||rows.filter(x=>x.round?.run===s.run).at(-1)!==r||s.open)return '';
  return String(s.run.report).split(/\n\s*\n/)[0].replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/`/g,'').replace(/^Pushed \S+ to PR #\d+\.\s*/,'').replace(/\s+/g,' ').trim().slice(0,260);};
 const repairTip=(r,s)=>{const why=fixing(r),did=reported(r,s);return `Repair${s.open?' (still running)':s.tone==='fail'?' (failed)':''}\n${tlClock(s.a)} to ${s.open?'now':tlClock(s.b)}, ${tlDur(s.b-s.a)}${why?`\nFixing: ${why}`:''}${did?`\nDone: ${did}`:''}`;};
 const tip=(k,r,s)=>k==='agent'&&s.label==='hooks'?`Commit and push hooks${s.open?' (still running)':s.why?' (failed, nothing pushed)':''}\n${tlClock(s.a)} to ${s.open?'now':tlClock(s.b)}, ${tlDur(s.b-s.a)}${s.why?`\n${s.why}`:''}`:s.noCode?`Agent: ${s.label} (no code change)${s.open?' (still running)':''}\n${tlClock(s.a)} to ${s.open?'now':tlClock(s.b)}, ${tlDur(s.b-s.a)}${k==='e2e'?'\nThe E2E run it started is its own bar in this row.':''}`:k==='agent'&&s.label==='not started'?`Repair did not start, nothing on the PR changed\n${tlClock(s.a)} to ${tlClock(s.b)}${s.run?.error?`\n${s.run.error}`:''}`:k==='agent'&&s.tone!=='wait'?repairTip(r,s):`${k!=='agent'&&s.label||name(k)}${s.oid?` on ${s.oid.slice(0,7)}`:''}: ${s.point?'left draft':TL_WORD[s.tone]||s.tone}${s.open?' (still running)':''}\n${tlClock(s.a)}${s.point?'':` to ${s.open?'now':tlClock(s.b)}, ${tlDur(s.b-s.a)}`}${s.tests?`\n${s.tests.kept?'Reran: ':''}${[s.tests.passed&&`${s.tests.passed} passed`,s.tests.failed&&`${s.tests.failed} failed`,s.tests.running&&`${s.tests.running} running`].filter(Boolean).join(', ')||'no E2E test jobs ran'}${s.tests.failedNames?.length?`\nFailed: ${s.tests.failedNames.join(', ')}`:''}${s.tests.kept?`\nKept from earlier attempts, not rerun: ${[s.tests.kept.passed&&`${s.tests.kept.passed} passed`,s.tests.kept.failed&&`${s.tests.kept.failed} failed`].filter(Boolean).join(', ')}`:''}`:''}${s.run?`\n${s.run.command||''}`:''}`;
 // One color per agent, a lighter shade for each later round it ran, so an agent's rounds read as one group.
 const agents=[...new Set(rows.map(r=>r.round?.run).filter(Boolean))],agentNo=run=>agents.indexOf(run)+1;
 const shade=r=>{const run=r.round?.run;return run?rows.filter(x=>x.round?.run===run).indexOf(r):0;};
 const hue=r=>r.round?TL_AGENT_HUES[(agentNo(r.round.run)-1)%TL_AGENT_HUES.length]:null;
 // How a round ended: the station that failed in it, else why its agent ended, else what resumed the agent.
 const endOf=r=>{if(r.self)return r.self.status==='running'?{kind:'run',text:'Running'}:r.self.status==='completed'?{kind:'done',text:'Finished'}:{kind:'interrupt',text:'Stopped'};const run=r.round?.run;
  // A failure the round got past (a rerun went green and its Goal ended ready afterwards) no longer names the round.
  const stops=liveStops(r),past=r.ended&&run?.goal?.end&&PASSED_END.has(run.goal.end.kind)&&(Date.parse(run.finishedAt)||0)>(stops.at(-1)?.at??Infinity);
  if(stops.length&&!past)return {kind:'fail',text:stops.at(-1).label};
  // A push made outside Warp Speed has no agent to end it: its own commit's checks say how it stands.
  if(!run&&r.outside){const p=r.pushes.filter(p=>p.l.oid).at(-1),t=p?ciTone(p.l):'none',open=Object.entries(r.cells).some(([k,c])=>!['agent','ready'].includes(k)&&c.some(s=>s.open&&!s.point));
   return open||t==='run'?{kind:'run',text:'Running'}:t==='fail'?{kind:'fail',text:'Failed'}:t==='pass'?{kind:'pass',text:'Passed'}:null;}
  if(!run)return null;if(r.ended){if(run.status==='stopped')return {kind:'interrupt',text:'Interrupted',why:'Stopped before it finished: the Stop button, or Warp Speed restarting.'};
   if(run.goal?.end){const [kind,text]=goalEndBox(run.goal.end);return {kind,text,why:run.goal.end.reason};}
   return run.status==='failed'?r.hookFail?{kind:'fail',text:'Push failed',why:r.hookFail.why}:{kind:'fail',text:'Failed',why:run.error||''}:{kind:'done',text:'Finished',why:run.prNext?.[pr.number]?.reason||''};}
  return run.status==='running'&&head(r)?{kind:'run',text:'Running'}:{kind:'done',text:'Resumed'};};
 const rowCls=r=>[head(r)&&'head',r.round&&rows[rows.indexOf(r)-1]?.round?.run===r.round.run&&'cont',!r.round&&!r.self&&'pre',r.self&&'self'].filter(Boolean).join(' ');
 const rowVars=(r,n)=>`--lanes:${n}${r.round?`;--tl-hue:${hue(r)};--tl-k:${Math.min(3,shade(r))}`:''}`;
 const ciTone=l=>({SUCCESS:'pass',FAILURE:'fail',ERROR:'fail',PENDING:'run',EXPECTED:'run'})[l.ci]||'none',head=r=>r===rows.at(-1);
 if(!pr.issue&&rows.at(-1)?.round)tlHeads.set(pr.id,{key:lapsCache.get(pr.id)?.head,no:rows.at(-1).round.no,...(e=>({kind:e?.kind||'done',text:e?.text||''}))(endOf(rows.at(-1)))});
 // A push made outside Warp Speed after the latest round holds the head: the box says how its own checks stand, not the round.
 else if(!pr.issue&&rows.at(-1)?.outside)tlHeads.set(pr.id,{key:lapsCache.get(pr.id)?.head,no:roundCount(starts)||1,outside:true,...(e=>({kind:e?.kind||'wait',text:e?.text||'Pushed'}))(endOf(rows.at(-1)))});
 const rowTone=r=>liveStops(r).length?'fail':r.pushes.length?ciTone(r.pushes.at(-1).l):'none';
 const roundName=(r,i)=>r.self?(r.self.intent==='self-apply'?'Apply fixes':'Self-improve'):r.round?`Round ${r.round.no}${r.round.cont?', continued':''}`:'Outside Warp Speed',roundRun=r=>r.round?`${ACTIONS[runAction(r.round.run)]?.label||'Warp Speed'}${r.round.n>1?` round ${r.round.n}`:''}`:'';
 // Newest round first: the latest few show, earlier ones fold until asked for. Folding a single round saves nothing on an
 // open PR; a landed one opens on its last two rounds.
 const keep=done?TL_LANDED:TL_SHOWN,newest=[...rows].reverse(),foldable=newest.length>keep+(done?0:1),unfolded=!foldable||tlAllRounds.has(pr.id),shown=unfolded?newest:newest.slice(0,keep);
 // One clock for every row, so a push's work lines up with the idle stretches and the other pushes. A landed PR's clock
 // fits the rounds it shows.
 const fitRows=done?[...shown].reverse():rows;
 const t0=Math.max(since,Math.min(fitRows[0].from,...fitRows.flatMap(r=>Object.values(r.cells).flat().map(s=>s.a))))-(done?TL_AFTER:TL_LEAD),t1=Math.max(now,...rows.map(r=>r.to),t0+36e5)+(done?TL_AFTER:TL_AHEAD);
 // Opens on the last 6 hours, scrolled to now; earlier work is a drag to the left.
 if(done)tlLanded.add(pr.id);else tlLanded.delete(pr.id);
 if(!tlView.has(pr.id))tlView.set(pr.id,tlHome(pr.id));
 const span=tlView.get(pr.id).span;if(span){const z=Math.max(1,Math.min(TL_ZOOM_MAX,(t1-t0)/(span+(done?TL_AFTER:TL_AHEAD))));tlView.set(pr.id,{z,left:1-1/z,follow:true,span});}
 // A timeline replay fits every round in view and sweeps across them; see jlTimelinePlay.
 const play=jl.tlPlay?.id===pr.id,fit=(tlByRound||gameOn())&&!pr.issue&&!play,z=play?1:tlZoomOf(pr.id);
 const x=t=>Math.max(0,Math.min(100,(t-t0)/(t1-t0)*100)),step=[5,10,15,30,60,120,180,360,720].map(m=>m*6e4).find(v=>(t1-t0)/v<=9*z)||864e5,ticks=[];
 for(let t=Math.ceil(t0/step)*step;t<=t1;t+=step)ticks.push(t);
 const stationOf=k=>TL_ROWS.find(r=>r[1]===k)[0];
 // A push's runs stack into as few sub-lanes as fit without overlap; Ready stays a marker on its rail.
 // Runs of one kind that would touch at this zoom draw as one bar with a count, so a busy round stays one or two lanes tall.
 const worst=['fail','run','warn','resolved','agent','pass','wait','none'];
 const merge=(k,c)=>{const out=[];for(const s of [...c].sort((a,b)=>a.a-b.a)){const p=out.at(-1);
  if(p&&x(s.a)<=Math.max(x(p.b),x(p.a)+1.2/z)+.4/z&&tlGroup(p.tone)===tlGroup(s.tone)&&(k!=='agent'||p.label===s.label)){const parts=[...(p.parts||[p]),s];out[out.length-1]={a:p.a,b:Math.max(p.b,s.b),open:parts.some(q=>q.open),tone:worst.find(t=>parts.some(q=>q.tone===t))||s.tone,parts};}else out.push(s);}
  return out.map(s=>({k,s}));};
 // A paused agent is not drawn: the hosted runs it waits on already fill that stretch.
 /* The agent's work is packed first and its lane then swapped with the middle one, so the repair runs along the round's
    rail into its push marker and the checks branch above and below it. */
 const lanes=r=>{const items=Object.entries(r.cells).filter(([k])=>k!=='ready').flatMap(([k,c])=>merge(k,c.filter(s=>s.tone!=='wait'))).sort((a,b)=>(a.k==='agent')===(b.k==='agent')?a.s.a-b.s.a:a.k==='agent'?-1:1),ends=[];
  for(const it of items){const a=x(it.s.a),b=Math.max(a+1.2/z,x(it.s.b));let i=ends.findIndex(e=>e+0.4/z<=a);if(i<0){i=ends.length;ends.push(0);}ends[i]=b;it.lane=i;it.l=a;it.w=b-a;}
  let count=Math.max(1,ends.length);
  if(items.some(it=>it.k==='agent')){if(count%2===0)count++;const m=(count-1)/2;for(const it of items)it.lane=it.lane===0?m:it.lane===m?0:it.lane;}
  return {items,count};};
 const runSeg=(r,{k,s,lane,l,w})=>{if(s.parts){const what=k==='agent'?'Repair':name(k),tones=worst.filter(t=>s.parts.some(q=>q.tone===t)).map(t=>`${s.parts.filter(q=>q.tone===t).length} ${TL_WORD[t]||t}`).join(', ');
  return `<i class="jl-tl-seg tone-${s.tone} ${s.open?'open':''} k-${k} merged" style="left:${l}%;width:${w}%;--lane:${lane}" title="${esc(`${s.parts.length} ${what} runs: ${tones}\n${tlClock(s.a)} to ${s.open?'now':tlClock(s.b)}\nZoom in to see each one.`)}">${s.tone!=='wait'?`${icon(JOURNEY_STATIONS[stationOf(k)][0])}<span>${w*z>2.4?`×${s.parts.length}`:''}</span>`:''}</i>`;}
  const at=s.station??stationOf(k),what=s.label?s.label[0].toUpperCase()+s.label.slice(1):JOURNEY_STATIONS[at][1],text=w*z>7?`${what} ${tlDur(s.b-s.a)}`:w*z>2.4?'':null;
  const tag=s.url?'a':'i',link=s.url?` href="${esc(s.url)}" target="_blank" rel="noopener noreferrer"`:'',open=s.url?`\nClick to open it on GitHub${s.tone==='fail'?', at the failed run':''}.`:'';
  return `<${tag} class="jl-tl-seg tone-${s.tone} ${s.open?'open':''} k-${k}"${link} style="left:${l}%;width:${w}%;--lane:${lane}" title="${esc((s.label&&k==='agent'&&s.label!=='hooks'?`${what} #${pr.number}${s.open?' (still running)':''}\n${tlClock(s.a)} to ${s.open?'now':tlClock(s.b)}, ${tlDur(s.b-s.a)}`:tip(k,r,s))+open)}">${tlFill(s)}${text!=null&&s.tone!=='wait'?`${icon(s.icon||JOURNEY_STATIONS[at][0])}${text?`<span>${esc(text)}</span>`:''}`:''}</${tag}>`;};
 /* Each check run on a push branches from that push's marker to where the run starts, so a glance shows every check
    started after the push and ran on that commit. Lane geometry follows the .jl-tl-seg and .jl-tl-sha rules. */
 const TL_LANE_PX=16,links=(r,items,count)=>r.pushes.filter(p=>p.l.oid).flatMap(p=>{const px=x(p.at),mid=(count*TL_LANE_PX+22)/2;return items.filter(it=>it.k!=='agent'&&(it.s.oid||it.s.parts?.[0]?.oid)===p.l.oid&&it.l>px).map(it=>{
   const y=11+it.lane*TL_LANE_PX+(TL_LANE_PX-3)/2,down=y>=mid,top=Math.min(y,mid),h=Math.max(1,Math.abs(y-mid)),after=Math.max(0,(it.s.a-p.at));
   return `<i class="jl-tl-link ${down?'down':'up'} k-${it.k}" style="left:${px}%;width:${it.l-px}%;top:${top}px;height:${h}px" title="${esc(`${name(it.k)} on ${p.l.oid.slice(0,7)} started ${after<6e4?'under a minute':tlDur(after)} after the push`)}"></i>`;});}).join('');
 // The orb takes the color of the agent on the latest round, in that round's shade.
 const more=foldable?`<button type="button" class="jl-tl-more" data-do="tlRounds" data-id="${esc(pr.id)}" aria-expanded="${unfolded}">${icon(unfolded?"up":"down")}${unfolded?`Show the latest ${keep} only`:`Show ${plural(newest.length-keep,"earlier round")}`}</button>`:"";
 const lastRound=newest.find(r=>r.round);jl.agentTone.set(pr.id,lastRound?{hue:hue(lastRound),k:Math.min(3,shade(lastRound))}:null);
 /* Rounds view: one equal column per round, oldest first, and one row per station, so a short round reads as clearly as a
    long one. Inside a column its bars keep that round's own clock; the bottom edge says when each round began. */
 // Each round's header: its number and status, which stations failed in it, and what it fixed from the round before.
 // The latest round on an open head reads the head as its stations do, whatever its goal last saw; earlier rounds keep
 // how they ended.
 const hs=headNow(pr);
 const roundStatus=(r,end)=>head(r)&&r.round?.run?.status==='running'?['run','Running']:head(r)&&hs?[hs.verdict.kind,hs.verdict.text]:roundFails(r).some(f=>f.n)||end?.kind==='fail'?['fail','Failed']:end?.kind==='pass'?['pass','Passed']:end?.kind==='run'?['run','Running']:end?['wait',end.kind==='done'?'Done':end.text]:null;
 /* A round's failures are its last push's at each station: failed checks for CI and Images, CodeRabbit's findings, failed
    E2E jobs, failed PR Advisor runs. Each is set beside the round before's, so a glance says whether the fixes cut them. */
 const lapOf=new Map(laps.map(l=>[l.oid,l]));
 // Open minor CodeRabbit threads are advice: not a failure, and not a pass either. The station shows the same count.
 const minorOpen=l=>l?.stations?.rabbit==='partial'?Number(l.advice??l.open??l.findings)||0:0;
 const tally=r=>{const out=new Map();for(const [k,c] of Object.entries(r.cells)){if(['agent','ready'].includes(k))continue;const segs=c.filter(s=>!s.open&&!s.point&&s.oid).sort((p,q)=>p.a-q.a),oid=segs.at(-1)?.oid;if(!oid)continue;
   const l=lapOf.get(oid),mine=segs.filter(s=>s.oid===oid),failed=mine.filter(s=>s.tone==='fail').length;
   if(k==='rabbit'){r.advice=minorOpen(l);r.rabbitOid=oid;}
   if(k==='rabbit'&&l?.oid===pr.headRefOid&&l.hist&&!l.stations.rabbit){r.unreviewed=true;continue;}
   const n=k==='rabbit'?(l?.stations?.rabbit==='partial'?0:l?.findings):k==='e2e'?l?.e2e?.failed:k==='advisor'?failed:l?.fails?.[k];out.set(k,Math.max(failed?1:0,Number.isFinite(n)?n:failed));
   (r.units||={})[k]=!Number.isFinite(n)||k==='advisor'?'runs':k==='rabbit'?'findings':k==='e2e'?'jobs':'checks';}
  const pushed=Object.values(r.cells).flat().filter(s=>s.oid&&!s.open).sort((p,q)=>p.a-q.a).at(-1)?.oid,l=lapOf.get(pushed);
  if(!out.has('rabbit')&&l&&Number.isFinite(l.findings)&&l.stations?.rabbit){r.advice=minorOpen(l);r.rabbitOid=pushed;out.set('rabbit',l.stations.rabbit==='partial'?0:l.findings);(r.units||={}).rabbit='findings';}
  else if(!out.has('rabbit')&&l&&l.findings==null)r.unreviewed=true;
  return out;};
 // The head's row counts what the head's stations count now.
 const headTally=r=>{const out=new Map();r.units={};r.rabbitOid=pr.headRefOid;r.advice=hs.stations.rabbit.advice;r.unreviewed=hs.stations.rabbit.state==='unreviewed';
  for(const k of HEAD_STATIONS){const st=hs.stations[k];if(!st.state||k==='rabbit'&&r.unreviewed)continue;out.set(k,st.state==='failed'?Math.max(1,st.n):0);r.units[k]=st.unit;}
  return out;};
 const tallies=new Map(rows.map(r=>[r,head(r)&&hs?headTally(r):tally(r)]));
 // The latest round on the head reads CodeRabbit as it stands now; an earlier round on the same push keeps what it found.
 for(const [r,t] of tallies){const l=lapOf.get(r.rabbitOid);if(!l?.hist||!t.has('rabbit')||rows.filter(x=>x.rabbitOid===r.rabbitOid).at(-1)===r)continue;
  t.set('rabbit',l.hist.rabbit==='partial'?0:Number(l.hist.findings)||0);}
 const roundFails=r=>{const now=tallies.get(r),i=rows.indexOf(r),prev=rows.slice(0,i).reverse().find(x=>x.round&&tallies.get(x)?.size),was=prev?tallies.get(prev):new Map();
  const keys=[...new Set([...now.keys(),...was.keys()])].filter(k=>now.get(k)||now.has(k)&&was.get(k));
  return keys.map(k=>{const n=now.get(k)||0,d=n-(was.get(k)||0);return {k,n,d,name:name(k),fresh:prev&&!was.get(k)};}).concat(r.hookFail?[{k:'hooks',n:1,d:0,name:'Push hooks'}]:[],head(r)&&hs?hs.blockers.map(b=>({k:`gate:${b.id}`,n:1,d:0,name:b.text})):[]);};
 // The PR's round chip reads the latest round as the timeline states it, failures included.
 if(!pr.issue&&(rows.at(-1)?.round||rows.at(-1)?.outside)&&tlHeads.has(pr.id)){const st=roundStatus(rows.at(-1),endOf(rows.at(-1)));if(st)tlHeads.set(pr.id,{...tlHeads.get(pr.id),kind:st[0],text:st[1]});}
 const roundGrid=()=>{
  // Every round is drawn; the hour range sets the column width so the rounds in it fill the view, and earlier ones are a scroll or drag to the left.
  // A landed PR's columns fit the rounds the timeline shows.
  const vis=Math.max(1,done?shown.length:(span?rows.filter(r=>r.to>=now-span||head(r)):rows).length),earlier=rows.length-vis;
  // An idle stretch draws at most TL_IDLE_FOLD wide, so a week of waiting on a maintainer does not squash the round's work.
  const fold=(r,t)=>t-r.idle.reduce((cut,[p,q])=>q-p>TL_IDLE_FOLD&&t>p?cut+(Math.min(t,q)-p)*(1-TL_IDLE_FOLD/(q-p)):cut,0);
  const at=(r,t)=>{const b=Math.max(r.end,r.from+6e4),a=r.from-Math.min(TL_LEAD,Math.max(6e4,(fold(r,b)-r.from)*.05));return Math.max(0,Math.min(100,(fold(r,t)-a)/(fold(r,b)-a)*100));};
  const pack=(r,segs)=>{const ends=[];return [...segs].sort((p,q)=>p.a-q.a).map(s=>{const l=at(r,s.a),w=Math.max(2,at(r,s.b)-l);let i=ends.findIndex(e=>e<=l);if(i<0){i=ends.length;ends.push(0);}ends[i]=l+w;return {s,l,w,lane:i};});};
  /* Repair sits in the middle row, as it runs along the rail in the Clock view, and each check that started on a push
     branches from that push's diamond: a stem leaves the diamond and runs up or down to the furthest row it reached. */
  const keys=['ci','images','agent','advisor','rabbit','e2e'].map(k=>TL_ROWS.find(r=>r[1]===k)),mid=keys.findIndex(([,k])=>k==='agent');
  const packs=new Map(),packed=(r,k)=>{const key=`${r.from}:${k}`;if(!packs.has(key))packs.set(key,pack(r,(r.cells[k]||[]).filter(s=>s.tone!=='wait'&&!s.point)));return packs.get(key);};
  const branches=r=>r.pushes.filter(p=>p.l.oid).map(p=>{const x=at(r,p.at),rows=keys.map(([,k],j)=>j===mid?[]:packed(r,k).filter(g=>g.s.oid===p.l.oid&&g.l>=x));
   const on=rows.map((g,j)=>g.length?j:null).filter(j=>j!=null);return {x,rows,above:Math.min(mid,...on),below:Math.max(mid,...on),y:pushY(r,x)};});
  /* A grid row is as tall as its tallest cell in any round, so the push diamond sits on the lane of the repair run it
     ends rather than halfway down the row: repair, push hooks and diamond read as one line. */
  const pushY=(r,x)=>{const g=packed(r,'agent').filter(g=>g.l<=x+.5).sort((p,q)=>Math.abs(p.l+p.w-x)-Math.abs(q.l+q.w-x))[0];return 6+(g?.lane||0)*17+7.5;};
  const links=(r,j,k)=>branches(r).map(b=>{const y=g=>6+g.lane*17+7;
   if(j===mid)return `${b.above<mid?`<i class="jl-rg-thru" style="left:${b.x}%;top:0;height:${b.y}px"></i>`:''}${b.below>mid?`<i class="jl-rg-thru" style="left:${b.x}%;top:${b.y}px;bottom:0"></i>`:''}`;
   const thru=j<mid?b.above<j:b.below>j,g=b.rows[j];if(thru)return `<i class="jl-rg-thru" style="left:${b.x}%;top:0;bottom:0"></i>`;if(!g.length)return '';
   const reach=j<mid?Math.min(...g.map(y)):Math.max(...g.map(y));
   return `<i class="jl-rg-thru k-${k}" style="left:${b.x}%;${j<mid?`top:${reach}px;bottom:0`:`top:0;height:${reach}px`}"></i>`;}).join('');
  const cell=(r,k,j)=>{const segs=packed(r,k),n=Math.max(1,...segs.map(s=>s.lane+1));
   const pushes=k==='agent'?r.pushes.filter(p=>p.l.oid).map(p=>`<i class="jl-rg-push tone-${ciTone(p.l)}" style="left:${at(r,p.at)}%;top:${pushY(r,at(r,p.at))}px" title="${esc(`${p.l.oid.slice(0,7)} pushed ${tlClock(p.at)}${p.l.oid===pr.headRefOid?' (head)':''}\n${p.l.title||''}`)}"></i>`).join(''):'';   return `<div class="jl-rg-cell ${head(r)?'head':''} ${j%2?'alt':''}" style="--n:${n}">${segs.map(({s,l,w,lane})=>{const st=s.station??stationOf(k),what=s.label?s.label[0].toUpperCase()+s.label.slice(1):JOURNEY_STATIONS[st][1],tag=s.url?'a':'i';
    // Each bar is a size container: its stylesheet shows the name only where the bar is wide enough, and the icon where it fits.
    return `<${tag} class="jl-tl-seg tone-${s.tone} ${s.open?'open':''} k-${k}"${s.url?` href="${esc(s.url)}" target="_blank" rel="noopener noreferrer"`:''} style="left:${l}%;width:${w}%;--lane:${lane}" title="${esc(tip(k,r,s))}">${tlFill(s)}<b class="jl-rg-bar">${icon(s.icon||JOURNEY_STATIONS[st][0])}<span>${esc(s.b-s.a<6e4?what:`${what} ${tlDur(s.b-s.a)}`)}</span></b></${tag}>`;}).join('')}${links(r,j,k)}${pushes}</div>`;};
  const idleCell=(r,alt)=>`<div class="jl-rg-cell ${head(r)?'head':''} ${alt?'alt':''}">${r.idle.map(([a,b])=>`<i class="jl-rg-idle${b-a>TL_IDLE_FOLD?' folded':''}" style="left:${at(r,a)}%;width:${at(r,b)-at(r,a)}%" title="${esc(`Idle ${tlDur(b-a)}: ${tlClock(a)} to ${tlClock(b)}${b-a>TL_IDLE_FOLD?'\nDrawn shorter than it was, so the work around it stays readable.':''}`)}">${b-a>TL_IDLE_FOLD?`<span>${tlDur(b-a)}</span>`:''}</i>`).join('')}</div>`;
  // Each round's header says what its agent is doing, or did, and how its checks went.
  const plain=t=>String(t||'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[`*]/g,'').replace(/\s+/g,' ').trim();
  const roundWork=r=>{const run=r.round?.run;if(!run)return '';
   const ps=(run.progress||[]).filter(p=>{const t=Date.parse(p.at);return p.kind!=='command'&&t>=r.from&&t<r.to&&!/^(?:\/|Round \d+ of \d+:|The agent is paused)|\(restored from the agent log\)/.test(String(p.text||''));}),own=ps.filter(p=>!/^(?:Waiting for|Warp Speed |Checkout ready)/.test(String(p.text||''))),p=(own.length?own:ps).at(-1),said=p?plain(p.text).split(/(?<=\.)\s+/)[0].replace(/\b(?=[0-9]*[a-f])([0-9a-f]{7})[0-9a-f]{3,33}\b/g,'$1'):'';
   if(run.status==='running'&&head(r)&&said)return said;
   const s=r.cells.agent.filter(s=>s.run&&s.tone!=='wait').at(-1);
   const did=s&&!s.open&&run.report&&rows.filter(x=>x.round?.run===run).at(-1)===r?plain(String(run.report).split(/\n\s*\n/).find(t=>!/^\s*(?:#|\||[-*] |```|Queue:|Observed:)/.test(t)&&plain(t).length>20)||'').replace(/^Selected scope: [^.]*\.\s*/,'').replace(/^Pushed \S+ to PR #\d+\.\s*/,'').split(/(?<=\.)\s+/)[0].replace(/\b(?=[0-9]*[a-f])([0-9a-f]{7})[0-9a-f]{3,33}\b/g,'$1'):'';
   return did?`Did: ${did}`:said;};
  const roundFixed=r=>{const items=fixing(r).split('; ').filter(Boolean).map(t=>t.replace(/ failed$/,'').replace(/^review comments from (.+?)( \(changes requested\))?$/,'review from $1$2'));
   const named=[...new Set(items.some(t=>t==='CI')?items.filter(t=>!/^failing CI on /.test(t)):items.map(t=>t.replace(/^failing CI on \S+$/,'CI')))];
   return named.filter(t=>!(t==='CodeRabbit'&&named.includes('CodeRabbit findings'))).join(', ');};
  // Each failure count with its change against the round before, as a percentage of what that round had.
  const change=f=>{const was=f.n-f.d;return !f.d?'':was?`${f.d>0?'▲':'▼'}${Math.round(Math.abs(f.d)/was*100)}%`:'new';};
  const failList=fails=>fails.map(f=>{const c=change(f);return `<span class="${f.n?'':'ok'}">${esc(f.name)}: ${f.n}${c?` <b class="${f.d>0?'up':'down'}">(${c})</b>`:''}</span>`;}).join(', ');
  const roundClear=(r,fails)=>{const now=tallies.get(r)||new Map(),shown=new Set(fails.map(f=>f.k)),run=Object.entries(r.cells).filter(([k,c])=>!['agent','ready'].includes(k)&&c.some(s=>s.open&&!s.point)).map(([k])=>k);
   return {passed:[...now].filter(([k,n])=>!n&&!shown.has(k)&&!run.includes(k)&&!(k==='rabbit'&&r.advice)).map(([k])=>name(k)),running:run.map(name)};};
  const roundAsked=r=>{const at=r.round?.a,p=(r.round?.run?.progress||[]).find(p=>Math.abs(Date.parse(p.at)-at)<2000&&/^Round \d+ of \d+: /.test(String(p.text||'')));return /\bFixing: (.+?)\.?$/.exec(String(p?.text||''))?.[1]||'';};
  const roundHead=(r,end)=>{const st=roundStatus(r,end),fails=roundFails(r),box=head(r)&&tlHeads.get(pr.id);if(st&&box?.outside)Object.assign(box,{kind:st[0],text:st[1]});const clear=roundClear(r,fails),fixed=r.round?roundAsked(r)||roundFixed(r):'',work=roundWork(r).replace(/^Did: /,''),repair=fixed||work;
   const tip=`At the end of this round, against the round before:\n${fails.map(f=>`${f.name}: ${f.n} failed${r.units?.[f.k]?` ${r.units[f.k]}`:''}, ${f.n-f.d} the round before`).join('\n')}`;
   return `<strong>${r.round?`Repair Round: ${r.round.no}${r.round.cont?', continued':''}`:esc(roundName(r))}</strong>${r.round?`<small class="jl-rg-work" title="${esc([fixed&&`Fixing what the round before left failing: ${fixed}`,work].filter(Boolean).join('\n'))}">${r.round.cont?'Checks':'Repair'}: ${esc(repair||'no failures to fix')}</small>`:r.outside?(p=>p?`<small class="jl-rg-work" title="${esc(r.pushes.filter(q=>q.l.oid).map(q=>`${q.l.oid.slice(0,7)} ${q.l.title||''}`).join('\n'))}">Pushed: ${esc(`${p.l.oid.slice(0,7)} ${p.l.title||''}`.trim())}</small>`:'')(r.pushes.filter(q=>q.l.oid).at(-1)):''}${st?`<small class="jl-rg-fail"${fails.length?` title="${esc(tip)}"`:''}>Status: <em class="end-${st[0]}">${esc(st[1])}</em>${fails.length?` · ${failList(fails)}`:''}${clear.passed.length?` · <span class="ok">Passed: ${esc(clear.passed.join(', '))}</span>`:''}${clear.running.length?` · <span class="run">Running: ${esc(clear.running.join(', '))}</span>`:''}${r.advice&&!clear.running.includes(name('rabbit'))?` · <span class="wait">${esc(name('rabbit'))}: ${r.advice} minor</span>`:''}${r.unreviewed&&!clear.running.includes(name('rabbit'))?` · <span class="wait">${esc(name('rabbit'))}: not reviewed</span>`:''}</small>`:''}`;};
  const label=(i,k,j)=>`<div class="jl-rg-name k-${k} ${j%2?'alt':''}">${icon(JOURNEY_STATIONS[i][0])}${esc(k==='agent'?'Repair':JOURNEY_STATIONS[i][1])}</div>`;
  return `<div class="jl-rg-scroll" data-rg="${esc(pr.id)}" data-cols="${rows.length}" tabindex="0" aria-label="Rounds. Scroll, drag or use the arrow keys to move through earlier rounds."><div class="jl-rg" style="--cols:${rows.length};--vis:${vis}">
   <div class="jl-rg-corner">${earlier?`<small title="${esc(`${plural(earlier,"earlier round")} before ${done?`the last ${plural(vis,'round')}`:`the last ${span/36e5}h`}. Scroll or drag left to see ${earlier>1?"them":"it"}.`)}">${icon("left")}${earlier} earlier</small>`:""}</div>${rows.map(r=>{const end=endOf(r);return `<div class="jl-rg-round ${head(r)?'head':''}" title="${esc(`${roundName(r)}: ${tlClock(r.from)} to ${r.to>=now-6e4?'now':tlClock(r.to)}, ${tlDur(r.to-r.from)}${end?`\nEnded: ${end.text}${end.why?`. ${end.why}`:''}`:''}`)}">${roundHead(r,end)}</div>`;}).join('')}
   ${keys.map(([i,k],j)=>label(i,k,j)+rows.map(r=>cell(r,k,j)).join('')).join('')}
   ${rows.some(r=>r.idle.length)?`<div class="jl-rg-name k-idle ${keys.length%2?'alt':''}">${icon('moon')}Idle</div>${rows.map(r=>idleCell(r,keys.length%2)).join('')}`:''}
   <div class="jl-rg-corner"></div>${rows.map(r=>`<div class="jl-rg-time">${tlClock(r.from)}<small>${tlDur(r.to-r.from)}</small></div>`).join('')}
  </div></div>`;};
 return `<section class="jl-tl ${play?'playing':''}" aria-label="Agent timeline of this PR's pushes" data-tl-id="${esc(pr.id)}"${fit&&gameOn()?' data-game="1"':''} data-play="${esc(JSON.stringify([...shown].reverse().map(r=>[x(r.from),x(Math.min(r.to,now))])))}">
  <header class="jl-tl-head"><strong>${icon('clock')}Agent Timeline</strong>
   <span class="jl-tl-key">${TL_ROWS.filter(([i,k])=>k!=='ready'&&(k==='agent'||!jlHidden.has(i))).map(([i,k])=>{const w=k==='agent'?'Repair':JOURNEY_STATIONS[i][1],t=stageTime(k);
    return `<span class="k-${k}" title="${esc(t?`${w}: ${tlDur(t)} ${k==='agent'?'of agent work':'in total, overlapping runs counted once'}`:`${w}: no time spent`)}">${k==='agent'?icon('sparkles'):''}${icon(JOURNEY_STATIONS[i][0])}${esc(w)}${t?`<b>${tlDur(t)}</b>`:''}</span>`;}).join('')}${sum(idle)?`<span class="k-idle" title="Nothing working on the PR for 10 minutes or more">${icon('moon')}Idle<b>${tlDur(sum(idle))}</b></span>`:''}</span>
   ${(r=>r?`<button type="button" class="button ghost small jl-tl-halt" data-do="stopRun" data-id="${esc(r.id)}" title="Stop the Repair running on #${pr.number}. Nothing on GitHub is undone.">${icon('stop')}Stop Repair</button>`:'')(!pr.issue&&prRunning(pr))}
   ${done&&Number.isFinite(began)?`<small class="jl-tl-took" title="${esc(`${tlClock(began)} to ${tlClock(endAt)}`)}">${icon('merge')}Landed in <b>${tlDur(endAt-began)}</b></small>`:''}
   ${pr.issue?'<small>not pushed yet</small>':`<span class="jl-tl-mode" title="Clock: each round is a row on one clock. Rounds: each round is a column, the stations are rows.">${segmented('tlByRound',[['clock','Clock'],['rounds','Rounds']],fit?'rounds':'clock')}</span><button type="button" class="jl-tl-game" data-do="tlPlay" data-id="${esc(pr.id)}" hidden aria-hidden="true" tabindex="-1">${icon('play')}Play</button><button type="button" class="jl-tl-game jl-tl-shot" data-do="tlShot" data-shot-hide title="Copy a picture of this timeline to paste into Codex">${icon('camera')}Screenshot</button>${pageStyle()==='game'?`<span class="jl-cat-pick"><button type="button" class="jl-tl-game jl-tl-icon" data-do="tlGame" aria-pressed="${gameOn()}" aria-label="${gameOn()?'Stop game':'Play game'}" title="${gameOn()?'Stop the game and go back to the timeline (Esc)':'Play this timeline as a game: Space jumps, arrows run, Esc stops'}">${icon('gamepad')}</button><button type="button" class="jl-tl-game jl-tl-icon" data-do="catNap" aria-pressed="${Boolean(window.warpspeedCat?.napping?.())}" aria-label="${window.warpspeedCat?.napping?.()?'Wake the cat':'Cat nap'}" title="${window.warpspeedCat?.napping?.()?'Wake the cat up':'Let the cat take a nap'}">${icon('moon')}</button></span>`:''}<span class="jl-tl-span" data-tl-for="${esc(pr.id)}" title="${fit?"Show the rounds that ran in the last 12, 6, 3 or 1 hours.":"Hours shown back from now, with 1 hour ahead. Drag left for earlier, scroll to zoom."}">${segmented('tlSpan',TL_SPANS.map(h=>[h,`${h}h`]),span?span/36e5:'')}</span>`}</header>
  ${pr.issue?'':loopBanner(pr)}
  ${fit?roundGrid():`<div class="jl-tl-body">
   <div class="jl-tl-labels">${shown.map((r,i)=>{const n=lanes(r).count,pushed=r.pushes.filter(p=>p.l.oid).map(p=>p.l.oid.slice(0,7)),stop=r.stops.at(-1);
    const what=[pushed.length?`pushed ${pushed.join(', ')}`:pr.issue?'not pushed yet':'no push',stop&&stop.label].filter(Boolean).join(' · ');
    const end=endOf(r),agent=r.round?`Agent ${agentNo(r.round.run)} · ${ACTIONS[runAction(r.round.run)]?.label||'Warp Speed'}`:'';
    return `<div class="jl-tl-commit ${rowCls(r)}" data-at="${x(r.from)}" style="${rowVars(r,n)}" title="${esc(`${roundName(r,i)}${agent?` · ${agent}${r.round.n>1?`, its round ${r.round.n}`:''}`:''}: ${tlClock(r.from)} to ${r.to>=now-6e4?'now':tlClock(r.to)}\n${what}${end?`\nEnded: ${end.text}${end.why?`. ${end.why}`:''}`:''}${r.round?`\n${r.round.run.command||''}`:''}`)}"><i class="jl-tl-gem"></i><span><strong>${esc(roundName(r,i))}</strong>${agent?` <b>${esc(agent)}</b>`:''}<small>${tlClock(r.from)} · ${tlDur(r.to-r.from)}${(st=>st?` · <em class="end-${st[0]}">${esc(st[1])}</em>`:end?` · <em class="end-${end.kind}">${esc(end.text)}</em>`:'')(r.round||r.outside?roundStatus(r,end):null)}</small></span></div>`;}).join('')}${more}<span class="jl-tl-axis-pad"></span></div>
   <div class="jl-tl-view ${z>1?'zoomed':''}" data-tl="${esc(pr.id)}" tabindex="0" aria-label="Timeline. Scroll to zoom, drag or use the arrow keys to move, double-click to fit the day."><div class="jl-tl-plot" style="width:${z*100}%">
    ${shown.map(r=>{const {items,count}=lanes(r),ready=r.cells.ready.filter(s=>s.point);
     return `<div class="jl-tl-lane ${rowCls(r)}" data-at="${x(r.from)}" style="${rowVars(r,count)}">
      ${r.idle.map(([a,b])=>`<i class="jl-tl-idle" style="left:${x(a)}%;width:${x(b)-x(a)}%" title="${esc(`Idle ${tlDur(b-a)}: ${tlClock(a)} to ${tlClock(b)}`)}">${(x(b)-x(a))*z>6?`<b>idle ${tlDur(b-a)}</b>`:''}</i>`).join('')}
      <i class="jl-tl-rail" style="left:${x(r.from)}%;width:${Math.max(.3,x(r.to)-x(r.from))}%"></i>
      <i class="jl-tl-push" style="left:${x(r.from)}%" title="${esc(`${roundName(r)} started ${tlClock(r.from)}`)}"></i>
      ${links(r,items,count)}
      ${items.map(it=>runSeg(r,it)).join('')}
      ${r.pushes.filter(p=>p.l.oid).map(p=>`<i class="jl-tl-sha tone-${ciTone(p.l)} ${p.l.oid===pr.headRefOid?'head':''}" style="left:${x(p.at)}%" title="${esc(`${p.l.oid.slice(0,7)} pushed ${tlClock(p.at)}${p.l.oid===pr.headRefOid?' (head)':''}\n${p.l.title||''}`)}"><b>${esc(p.l.oid.slice(0,7))}</b></i>`).join('')}
      ${ready.map(s=>`<i class="jl-tl-pt" style="left:${x(s.a)}%" title="${esc(`Left draft ${tlClock(s.a)}: ready for review`)}"><b>ready</b></i>`).join('')}     </div>`;}).join('')}${more?'<i class="jl-tl-more-pad"></i>':''}
    <div class="jl-tl-axis">${ticks.map(t=>`<span class="${x(t)*z<4?'edge-l':x(t)*z>100*z-4?'edge-r':''}" style="left:${x(t)}%">${tlClock(t)}</span>`).join('')}</div>
    ${done?`<i class="jl-tl-now landed" style="left:${x(now)}%" title="${esc(`Landed ${tlClock(now)}`)}"><b>Landed ${esc(tlClock(now))}</b></i>`:`<i class="jl-tl-future" style="left:${x(now)}%" title="Ahead of now"></i>${ticks.filter(t=>t>now).map(t=>`<i class="jl-tl-future-tick" style="left:${x(t)}%"></i>`).join('')}
    <i class="jl-tl-now" style="left:${x(now)}%" title="Now"></i>`}<i class="jl-tl-veil"></i><i class="jl-tl-playhead"></i>
   </div></div>
  </div>`}
  ${pr.issue?'':roundFindingsStrip(pr)}
 </section>`;
}
function jlLapsFact(pr,round=false){
 const d=lapsFor(pr);if(!d?.laps?.length)return '';
 const n=d.laps.length,merges=d.laps.filter(l=>l.merge).length,plus=d.incomplete?'+':'',e=d.e2e;
 const pushes=`${n}${plus} ${n===1?'push':'pushes'}`,tag=(tone,t)=>`<em class="tone-${tone}">${t}</em>`;
 const line=({passed=0,failed=0,resolved=0,running=0},rest='')=>[passed&&tag('pass',`${passed} passed`),failed&&tag('fail',`${failed} failed`),resolved&&tag('resolved',`${resolved} resolved`),running&&tag('run',`${running} running`),rest&&`<span>${rest}</span>`].filter(Boolean).join('')||'<span>not run</span>';
 // A station's line counts pushes by its result there; pushes it never reached are named, not counted as passes.
 const count=key=>{const s=d.laps.map(l=>l.stations?.[key]??null),c=v=>s.filter(x=>x===v).length;return {passed:c('passed'),failed:c('failed'),resolved:c('resolved'),running:c('running'),none:c(null)};};
 const per=key=>{const t=count(key);return line(t,t.none&&t.none<n?`not run on ${t.none}`:'');};
 const {passed,failed}=count('ci'),head=d.laps.at(-1);
 // The latest push's own result at each station, beside the day's totals.
 const NOW={passed:['pass','passed'],failed:['fail','failed'],resolved:['resolved','resolved'],running:['run','running']};
 const now=(s,extra='')=>{const [tone,word]=NOW[s]||['none','not run'];return `${tag(tone,word)}${extra?`<span>${extra}</span>`:''}`;};
 const found=head.findings>0?(head.stations?.rabbit==='resolved'?`${plural(head.findings,'finding')} closed`:`${head.findings} ${head.findings===1?'finding':'findings'}`):'';
 const rows=[['CI',now(head.stations?.ci),per('ci')],['Images',now(head.stations?.images),per('images')],['CodeRabbit',now(head.stations?.rabbit,found),per('rabbit')],
  ['Advisor',now(head.stations?.advisor),per('advisor')],['E2E',e2eNow(head.e2e),e2eDay(e)]];
 const pop=`<div class="jl-pop" role="tooltip"><strong>${pushes} in the last 24 hours</strong><small>${churnSplit(d.laps,connections.github?.login||pr.author?.login)}</small>
  <table><thead><tr><th></th><th>${round?'Last push':'This push'} <code>${esc(head.oid.slice(0,7))}</code></th><th>Last 24h</th></tr></thead><tbody>
  ${rows.map(([k,a,b])=>`<tr><th>${k}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table>
  <small>CodeRabbit passes a push only when its review left no findings. Resolved means every finding on that push has since been closed on GitHub.</small></div>`;
 return `<span class="jl-fact jl-laps ${n>=6?'churn':''}" tabindex="0"><i></i>Churn<small>${pushes} in 24h</small>${pop}</span>`;
}
function jlCommitFact({pr,run,frame}){
 const from=run?.prHeads?.[pr.id]||run?.head,moved=from&&from!==pr.headRefOid,round=frame?.round===pr.headRefOid;
 const note=round?'':!moved?'':runPushedPR(run,pr)?` · pushed by this run from ${from.slice(0,7)}`:` · run started on ${from.slice(0,7)}`;
 const c=pr.recentCommits?.list?.at(-1)?.oid===pr.headRefOid?pr.recentCommits.list.at(-1):{oid:pr.headRefOid},[tone,word]=COMMIT_CI[c.ci]||['','CI not reported'];
 const title=`${c.title?`${c.title}\n`:''}${word}${c.at?` · committed ${relative(c.at)}`:''}\n${round?'A repair started from this commit. The stations show that new round; they restart from Commit when the fix is committed.':'The stations show this commit. A new push restarts them.'}`;
 const total=pr.recentCommits?.total||0;
 return `<span class="jl-fact jl-commit ${moved?'moved':''}"><i></i>Commit<span class="jl-sha head ${round?'stale':tone?`tone-${tone}`:''}" title="${esc(title)}"><code>${esc(c.oid.slice(0,7))}</code></span>${round?`<span class="jl-stale-to">→ local repair${frame.station===JS.change?'':', committed'}</span>`:''}${total>1?`<small>${total} commits in all</small>`:''}${esc(note)}</span>`;
}
const elapsed=t=>{const m=Math.max(1,Math.round((Date.now()-Date.parse(t))/60000));return m<60?`${m}m`:`${Math.floor(m/60)}h ${m%60}m`;};
const RUN_STAGE_NOW={prepare:'Preparing the checkout',review:'Reviewing the change',repair:'Editing the fix',checks:'Testing locally',delivery:'Pushing and checking gates',result:'Writing the report'};
const nextLabel=next=>next.watching?'Checks on this head':next.running?esc(next.verb):next.owner==='You'?'Your move':next.owner==='None'?'Done':`Waiting on ${esc(next.owner.toLowerCase())}`;
function pushedTag(pr){
 const n=pushedOnHead(runsForPR(pr).find(r=>r.kind==='command'&&!r.issueTask&&r.status!=='running'),pr);
 return n?`pushed ${plural(n,'commit')}`:'';
}
function lastRunLine(run,pr){
 const label=ACTIONS[runAction(run)]?.label||'Warp Speed',at=relative(run.finishedAt||run.lastActivityAt),outcome=runOutcome(run,pr);
 return outcome?`Last ${label} ${at}: ${outcome}.`:`Last Warp Speed ${label} run ${runState(run)[0].toLowerCase()} ${at}.`;
}
// The agent's own reason for where it stopped, while it still describes the PR's current head.
function runReason(run,pr){
 const a=pr.agentNext;
 return a?.runId===run?.id&&a.head===pr.headRefOid&&a.reason?` Why it stopped: ${a.reason.replace(/\.?$/,'.')}`:'';
}
/* Simulation only: the check categories the Guide's CI island shows. */
const DEMO_CI=failed=>[['governance',4,.08,'1m'],['docs',2,.1,'1m'],['build',12,.9,'13m'],['security',6,.7,'10m'],['ci',18,1,'15m']].map(([id,ran,end,mins])=>{const bad=failed&&id==='ci'?3:0,ok=ran-bad;
 return {id,name:CHECK_CATEGORIES.find(c=>c[0]===id)[1],label:CI_SHORT[id],passed:ok,failed:bad,running:0,skipped:0,ran,state:bad?'fail':'pass',
  ticks:Array.from({length:ok},(_,i)=>end*(i+1)/ok),fticks:Array.from({length:bad},(_,i)=>end*(.8+.2*(i+1)/bad)),end,mins};});
function demoFrame(f){
 const m=JOURNEY_MODES[jl.mode],failed=/failed/.test(f[1]),reached=Math.max(...journeyScenes[jl.mode].slice(0,jl.step+1).map(x=>x[0]));
 return {islands:f[0]===JS.ci?{[JS.ci]:DEMO_CI(failed)}:{},loop:reached>f[0]?reached:null,station:f[0],status:f[1],caption:f[2],detail:f[3],tone:failed?'ruby':f[0]===JL_LAST?'emerald':'amethyst',marks:f[4]?Array(f[4]).fill('bad'):['good'],note:f[4]?plural(f[4],'finding'):f[5]?`+${plural(f[5],'commit')}`:'new PR',layers:f[6],failed,
  num:jl.mode==='chain'?`#${2046+jl.cycle*5}-${2050+jl.cycle*5}`:`#${2041+jl.cycle}`,title:m.titles[jl.cycle%m.titles.length]};
}
async function loadLiveActivity(force=false){
 if(liveLocal.loading||(!force&&Date.now()-liveLocal.at<20000))return;
 liveLocal.loading=true;
 try{
  const shape=()=>orderLive(liveTargets(null,true)).map(e=>`${e.pr.id}${e.motion?'*':''}`).join();
  const before=shape();
  const r=await api('/api/live-activity');
  liveLocal.items=r.items||[];liveLocal.observedAt=r.observedAt;liveLocal.github=r.github||null;liveLocal.at=Date.now();
  if(shape()!==before&&['guide','workspace'].includes(ui.page))render();
  else if(document.getElementById('journey-live')?.classList.contains('compact')||jl.mode==='live')journeyRerender();
 }catch{liveLocal.at=Date.now();}
 finally{liveLocal.loading=false;}
}
setInterval(()=>{if(!document.hidden&&(['guide','workspace'].includes(ui.page)||ui.page==='prs'&&state.prs.some(pr=>pr.watch&&pr.state==='OPEN')))loadLiveActivity();if(!document.hidden)receiptMount();},30000);

function journeyResolve(){
 const live=liveEntries();
 if(jl.mode==='live'&&!live.length)jl.mode='autopilot';
 if(live.length&&!jl.userMode&&jl.mode!=='live'){jl.mode='live';jl.step=0;jl.prev=0;}
 return live;
}
/* Live draws no arrows back to Repair: every failing station sends the PR back to one repair pass, which the red
   station captions and the glowing Repair station already show. The demos keep theirs to teach the loop. */
function jlTrack({key,arcs,at,chain=false,extra=''}){
 const Y=JL_Y,H=JL_H,k=1,ist=jlRoots.get(key)?.island,io=islandOpen(ist)?islandOrb(ist):null;
 const wave=`M0 ${Y} L1000 ${Y}`,clip=`jl-lit-${String(key).replace(/[^\w-]/g,'')}`;
  return `<div class="jl-track ${io?"island-open island-restore":""}" ${io?`style="--n:${ist.cats.length}"`:""}><div class="jl-inner">
   <svg class="jl-sky" viewBox="0 0 1000 ${H}" preserveAspectRatio="none" aria-hidden="true">
    <clipPath id="${clip}" class="jl-lit-clip"><rect x="0" y="0" height="${H}" width="${jlFrac(at)*1000}"/></clipPath>
    <mask id="${clip}-gaps" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="${H}"><rect x="0" y="0" width="1000" height="${H}" fill="#fff"/>${PARALLEL.map(i=>`<rect class="jl-lit-gap" data-i="${i}" x="${jlFrac(i-.5)*1000}" y="0" width="0" height="${H}" fill="#000"/>`).join('')}</mask>
    <path class="jl-wave" d="${wave}"/><g mask="url(#${clip}-gaps)"><path class="jl-wave lit" d="${wave}" clip-path="url(#${clip})"/></g>${PARALLEL.map(i=>`<path class="jl-wave jl-wave-run" data-i="${i}" d="M${jlFrac(i-.5)*1000} ${Y} H${jlFrac(i+.5)*1000}" hidden/>`).join('')}
   </svg>
   <svg class="jl-sky jl-orbits" viewBox="0 0 1000 ${H}" aria-hidden="true">${arcs.map(([a,b],idx)=>`<path class="jl-orbit" data-arc="${a}-${b}" data-idx="${idx}" d="${jlArcPath(a,b,idx,{W:1000,r:27,Y,k})}"/>`).join('')}</svg>
   ${arcs.map(([a,b])=>`<i class="jl-arrow" data-arc="${a}-${b}" style="left:${jlFrac(a)*100}%;top:${Y-27}px" aria-hidden="true"></i>`).join('')}
   ${JL_GROUPS.map(([ids,why])=>{const g=ids.filter(i=>!jlHidden.has(i));return g.length<2?'':`<i class="jl-par" style="left:calc(${stationX(g[0])} - 54px);width:calc(${(jlFrac(g.at(-1))-jlFrac(g[0]))*100}% + 108px);top:${Y-44}px" title="${esc(why(nameList(g.map(i=>JOURNEY_STATIONS[i][1]))))}" aria-hidden="true"><b>run together</b></i>`;}).join('')}
   <svg class="jl-sky jl-forks" viewBox="0 0 1000 ${H}" aria-hidden="true"><path class="jl-fork" d=""/></svg>
   <ol class="jl-stations">${JOURNEY_STATIONS.map(([ic,label,sub],i)=>`<li class="jl-station go ${i===JL_LAST?'crown':''} ${i===JS.ci?'has-island':''}" style="left:${stationX(i)};top:${Y}px"${jlHidden.has(i)?' hidden':''} data-do="jlStationGo" data-station="${i}"><span class="jl-gem">${icon(ic)}</span><span class="jl-label"><strong>${label}</strong><small data-sub="${esc(sub)}">${esc(sub)}</small></span>${i===JL_LAST?'<span class="jl-burst" aria-hidden="true"></span>':''}</li>`).join('')}<li class="jl-self off" style="left:${stationX(JL_SELF)};top:${Y}px" data-do="selfImprove"><span class="jl-gem">${icon('sparkles')}</span><span class="jl-label"><strong>Self-improve</strong><small></small></span></li></ol>
   <i class="jl-event" style="left:${(jlFrac(JS.review)+jlFrac(JS.rabbit))*50}%;top:${Y}px" hidden><b></b></i>${extra}
   <div class="jl-island ${io?`open ${ist.flip?"flip":""} ${LANES_SHOWN.includes(ist.phase)?"ready":""} ${SPLIT.includes(ist.phase)?"split":""}`:""}" ${io?`data-num="${esc(ist.num)}" data-built="1"`:""} style="left:${stationX(io?ist.station:JS.ci)};top:${Y+ISLAND.top}px;${io?`--n:${ist.cats.length};--tw:${ist.tw}px;--room:${ist.room||210}px`:""}" aria-hidden="true"><i class="jl-island-stem"></i><div class="jl-island-pill"></div><i class="jl-island-spine"></i><ol class="jl-island-lanes">${io?islandLanes(ist):""}</ol><span class="jl-island-dots">${io?islandDots(ist):""}</span></div>
   <span class="jl-trail" aria-hidden="true">${'<i></i>'.repeat(8)}</span>
   <span class="jl-orb ${io?`jl-diving ${SPLIT.includes(ist.phase)?"jl-split":""}`:""} ${jlRoots.get(key)?.peek&&!jlRoots.get(key)?.flight?"peeking":""}" style="left:${io?`calc(${stationX(ist.station)} + ${io.x}px)`:stationX(at)};top:${io?io.y:Y}px" aria-hidden="true"><i class="jl-orb-ring"></i><i class="jl-orb-ring late"></i><i class="jl-orb-star"></i><i class="jl-orb-core"></i><span class="jl-witch">${WITCH_SVG}</span><span class="jl-plane">${PLANE_SVG}</span></span>
   <i class="jl-pin" style="left:${stationX(at)}" aria-hidden="true"></i>
   <div class="jl-rider" style="--x:${jlFrac(at)*100}"><article class="jl-ticket ${chain?'stacked':''}"><div class="jl-stub"><span class="jl-ticket-gem"></span><span class="jl-num"></span></div><div class="jl-ticket-body"><span class="jl-status"></span><span class="jl-parrows">${jlRoots.get('guide')?.par?.rows||''}</span><strong class="jl-title"></strong><footer><span class="jl-findings"></span><span class="jl-commits"></span><span class="jl-diff" hidden><b class="add"></b><b class="del"></b><span class="jl-diffbar" aria-hidden="true">${'<i></i>'.repeat(5)}</span><small></small></span>${chain?'<span class="jl-layers"><i></i><i></i><i></i><i></i><i></i></span>':''}</footer></div></article></div>
  </div></div>`;
}
/* Self-improve follows landing: a merged or closed PR's archived runs, reviews and CI history become findings the user
   picks fixes from; a self-apply run makes the picked fixes in Warp Speed. Both are learn runs scoped to that PR. */
const selfRuns=pr=>runsForPR(pr).filter(r=>r.intent==='self-improve');
const applyRuns=pr=>runsForPR(pr).filter(r=>r.intent==='self-apply');
/* What an apply run did with each fix, in the order it was given: its warpspeed-apply block, or the numbered
   "Applied" / "Skipped" lines of a report written before the block existed. */
function applyOutcome(run){
 const text=runReport(run)||'',m=/```warpspeed-apply\s*([\s\S]*?)```/.exec(text);let b=null;try{b=m&&JSON.parse(m[1]);}catch{}
 const commit=b?.commit||/Commit:\s*`?([0-9a-f]{7,40})/i.exec(text)?.[1]||'';
 const lines=[...text.matchAll(/^\s*(\d+)\.\s*\*\*\s*(Applied|Skipped)[^*]*\*\*:?\s*(.*)$/gim)].map(x=>({n:Number(x[1]),state:x[2].toLowerCase(),why:x[3].trim()}));
 const list=b?.fixes?.length?b.fixes:lines;
 return (run.fixes||[]).map((f,i)=>({...f,...(list.find(x=>Number(x.n)===i+1)||{}),commit,run}));
}
// The latest finished outcome for each problem across a PR's apply runs.
const appliedFixes=pr=>{const out=new Map();for(const r of applyRuns(pr).filter(r=>r.status==='completed').reverse())for(const o of applyOutcome(r))if(o.state)out.set(o.problem,o);return out;};
// Findings the user ticked to apply, by Self-improve run.
const selfPicks=new Map();
const selfFindings=run=>(selfBlock(run)?.findings||[]).map((f,i)=>({...f,i,problem:f.problem||f.cause||'',pickable:['check','library','project','engine'].includes(f.fix)&&Boolean(f.proposal)}));
/* The findings as a table to pick from: what went wrong, the recommended fix, where it belongs and what it cost. */
/* What a finding cost and what its fix would save, in the same unit: a bar of the cost with the saved share filled. */
function selfCost(f,tok,m,top){
 const mins=Boolean(f.costMins),cost=mins?f.costMins:tok;if(!cost)return '<span>not measured</span>';
 const saves=mins?f.savesMins:f.savesTokens,word=mins?m:n=>`${kTok(n)} tokens`,pct=saves!=null?Math.min(100,Math.round(100*saves/cost)):null;
 const width=mins?Math.max(8,Math.round(100*cost/top)):100;
 return `<strong>${esc(word(cost))}</strong><small>${mins?'lost':'guidance read'}</small>
  <span class="self-cost-bar${mins?'':' tok'}" style="width:${width}%"${f.saving?` title="${esc(f.saving)}"`:''}><b style="width:${pct??0}%"></b></span>
  <small class="${pct==null?'':pct<10?'low':'good'}">${pct==null?'saving not estimated':saves?`fix saves ${esc(word(saves))} (${pct<1?'under 1':pct}%)`:'fix saves nothing measurable'}</small>`;
}
function selfFixTable(run,pr){
 const outcomes=pr?[...appliedFixes(pr).values()]:[],outcome=f=>outcomes.find(o=>o.problem===f.problem)||outcomes.find(o=>o.fix===f.fix&&o.file&&o.file===f.file&&o.kind===f.kind);
 const proj=pr&&state.projects.find(q=>q.repo?.toLowerCase()===pr.repo?.toLowerCase()),where=f=>f.fix==='project'?`${proj?.name||'Project'} adapter`:FIX_WORD[f.fix]||f.fix||'';
 const found=selfFindings(run).map(f=>{const o=outcome(f);return o?{...f,outcome:o,pickable:f.pickable&&o.state!=='applied'}:f;}).sort((x,y)=>y.pickable-x.pickable||(y.costMins||0)-(x.costMins||0));if(!found.length)return '';
 const picked=selfPicks.get(run.id)||new Set(),m=n=>n?tlDur(n*6e4):'',top=Math.max(1,...found.map(f=>f.costMins||0));
 const ctx=run.selfTimeline?.context,tokens=f=>f.costTokens||(f.kind==='context'?ctx?.guidanceTokens:0)||0,fixable=found.filter(f=>f.pickable),lost=found.reduce((n,f)=>n+(f.costMins||0),0),all=fixable.length&&fixable.every(f=>picked.has(f.i));
 const ev=e=>Array.isArray(e)?e.join(', '):e||'';
 return `<section class="self-fixes"><div class="self-fixes-head"><div><h4>Findings</h4><p>${esc(plural(found.length,'finding'))} · ${esc(plural(fixable.length,'fix','fixes'))} you can apply${lost?` · ${esc(m(lost))} lost in total`:''}${found.some(tokens)?` · ${esc(kTok(Math.max(...found.map(tokens))))} tokens of context`:''}</p></div>
  ${fixable.length?`<label class="self-all"><input type="checkbox" data-change="selfPickAll" data-run="${esc(run.id)}" ${all?'checked':''}>Select all fixable</label>`:''}</div>
  <div class="self-table-wrap"><table class="self-fix-table"><thead><tr><th></th><th>Problem</th><th>Recommended fix</th><th>Where</th><th>Cost</th></tr></thead><tbody>
  ${found.map(f=>`<tr class="${f.pickable?'':'muted'}${picked.has(f.i)?' picked':''}"><td>${f.pickable?`<input type="checkbox" data-change="selfPick" data-run="${esc(run.id)}" value="${f.i}" ${picked.has(f.i)?'checked':''} aria-label="Apply this fix">`:''}</td>
   <td>${f.outcome?.state==='applied'?`<span class="self-done">${icon('check')}Applied${f.outcome.commit?` in ${esc(f.outcome.commit.slice(0,7))}`:''}</span>`:f.outcome?.state==='skipped'?`<span class="self-skipped" title="${esc(f.outcome.why||'')}">Skipped${f.outcome.why?`: ${esc(f.outcome.why.length>90?f.outcome.why.slice(0,89)+'…':f.outcome.why)}`:''}</span>`:''}${f.kind?`<span class="self-kind">${esc(String(f.kind).replace(/[-_]/g,' '))}</span>`:''}<p>${esc(f.problem)}</p>${ev(f.evidence)?`<small>${esc(ev(f.evidence))}</small>`:''}</td>
   <td><p>${esc(f.proposal||'')}</p>${f.saving?`<small class="self-saving">${icon('zap')}${esc(f.saving)}</small>`:''}${f.file?`<code>${esc(f.file)}</code>`:''}</td>
   <td><span class="self-where w-${esc(f.fix||'none')}">${esc(where(f))}</span></td>
   <td class="self-cost">${selfCost(f,tokens(f),m,top)}</td></tr>`).join('')}
 </tbody></table></div></section>`;
}
const selfBlock=run=>{const m=/```warpspeed-learn\s*([\s\S]*?)```/.exec(runReport(run)||'');try{return JSON.parse(m[1]);}catch{return null;}};
const FIX_WORD={check:'Project check',library:'Warp Speed library',project:'Project',engine:'Warp Speed engine',none:'Legitimate'};
/* Where the PR's time went, measured by Warp Speed before the agent started, and what the agent found costing it. */
const kTok=n=>n>=1e6?`${(n/1e6).toFixed(1)}M`:n>=1e3?`${Math.round(n/1e3)}k`:String(n||0);
/* Context is measured in tokens, not minutes: what guidance took and what output limits cut, across the PR's runs. */
const selfContext=c=>c?.runs?`<div class="self-context"><span class="self-context-title">Context</span>${[[`${kTok(c.guidanceTokens)} tokens`,`guidance over ${plural(c.runs,'run')}`],[`${kTok(c.cutTokens)} tokens`,'cut by output limits'],[`${c.maxPeakPct??'?'}%`,'peak context window'],[String(c.compactions||0),plural(c.compactions||0,'compaction').replace(/^\d+ /,'')]].map(([v,k])=>`<span><strong>${esc(v)}</strong>${esc(k)}</span>`).join('')}</div>`:'';
function selfLedger(run){
 const l=run?.selfTimeline?.ledger;if(!l)return run?.selfTimeline?.error?`<p class="hint">${icon('alert')}Warp Speed could not build the timeline: ${esc(run.selfTimeline.error)}</p>`:'';
 const m=n=>n==null?'not recorded':tlDur(n*6e4),total=l.totalMins||0;
 const parts=[['agent','Agent working',l.agentMins],['wait','Reviewer wait',l.humanWaitMins],['idle','Idle after hand-backs',l.idleAfterHandbackMins]].filter(([, ,v])=>v>0);
 const rest=Math.max(0,total-parts.reduce((n,[, ,v])=>n+v,0));if(rest)parts.push(['rest','Checks and queues',rest]);
 const stats=[['Opened to landed',m(l.totalMins),''],['Opened to Warp Speed clear',m(l.toClearMins),''],['Agent working',m(l.agentMins),plural(l.runs,'run')],['Reviewer wait',m(l.humanWaitMins),''],['Idle after hand-backs',m(l.idleAfterHandbackMins),'']];
 const flags=[l.stalemateRuns&&`${plural(l.stalemateRuns,'run')} in stalemates`,l.busyHandbacks&&`${plural(l.busyHandbacks,'hand-back')} while checks still ran`,l.carriedPushes&&`${plural(l.carriedPushes,'push','pushes')} carried a failure`,l.earlyPushes&&`${plural(l.earlyPushes,'push','pushes')} before results were in`].filter(Boolean);
 return `<section class="self-ledger"><h4>Where the time went</h4>
  <div class="self-stats">${stats.map(([k,v,sub],i)=>`<div class="self-stat${i?'':' lead'}"><span>${esc(k)}</span><strong>${esc(v)}</strong>${sub?`<small>${esc(sub)}</small>`:''}</div>`).join('')}</div>
  ${total&&parts.length?`<div class="self-bar" role="img" aria-label="Time breakdown">${parts.map(([k,t,v])=>`<i class="k-${k}" style="flex:${v}" title="${esc(`${t}: ${m(v)}`)}"></i>`).join('')}</div><div class="self-legend">${parts.map(([k,t,v])=>`<span><i class="k-${k}"></i>${esc(t)} ${esc(m(v))}</span>`).join('')}</div>`:''}
  ${selfContext(run.selfTimeline.context)}
  ${flags.length?`<div class="self-flags">${flags.map(f=>`<span>${icon('alert')}${esc(f)}</span>`).join('')}</div>`:''}${run.selfTimeline.note?`<p class="hint">${esc(run.selfTimeline.note)}</p>`:''}</section>`;
}
function selfState(pr){
 const run=selfRuns(pr)[0],landed=pr.state!=='OPEN';
 if(run?.status==='running')return {cls:'active where',sub:'learning',run};
 const applied=applyRuns(pr)[0];
 if(applied?.status==='running')return {cls:'active where',sub:'applying fixes',run};
 if(run?.status==='completed'){const n=selfFindings(run).filter(f=>f.pickable).length,o=applied?.status==='completed'?applyOutcome(applied):null,done=o?.filter(x=>x.state==='applied').length||0,skip=o?.filter(x=>x.state==='skipped').length||0;
  return {cls:'done where',sub:o?(o.some(x=>x.state)?[done&&`${done} applied`,skip&&`${skip} skipped`].filter(Boolean).join(' · '):`${plural(o.length,'fix','fixes')} run`):n?`${plural(n,'fix','fixes')} to pick`:'no fixes found',run};}
 if(run&&landed)return {cls:'fail where',sub:'stopped, retry',run};
 return landed?{cls:'ready where',sub:'ready'}:{cls:'off',sub:''};
}
function jlSelfPaint(root,pr){
 const el=root.querySelector('.jl-self');if(!el||!pr)return;
 const s=selfState(pr);el.className=`jl-self ${s.cls}`;el.dataset.id=pr.id;
 el.querySelector('small').textContent=s.sub;
 el.title=pr.state==='OPEN'?'Runs once this PR merges or closes.':'Turn this PR\'s archived runs, reviews and CI history into guidance.';
}
const LANE_TONE={pass:'green',fail:'red',warn:'amber',run:'amber',skip:'muted'};
function laneDetailDialog(c){
 const d=c.detail,maint=c.id==='decision:maintainer',lines=String(c.reason||'').split('\n').map(l=>l.trim()).filter(Boolean);
 const item=l=>{const m=/^(.+?):\s*(.+)$/.exec(l);return m?`<li><span>${esc(m[1])}</span>${badge(m[2],/fail/i.test(m[2])?'red':/pass|green/i.test(m[2])?'green':'amber')}</li>`:`<li><span>${esc(l)}</span></li>`;};
 const why=lines.length>1&&lines.every(l=>/^.+?:\s*\S/.test(l))?`<ul class="lane-why-list">${lines.map(item).join('')}</ul>`:`<p class="lane-why">${esc(lines.join(' ')||'The review gave no reason.')}</p>`;
 const others=d.lanes.filter(l=>l.id!==c.id).map(l=>`<li><button type="button" class="link-button" data-do="laneDetail" data-key="${esc(`${l.id}:${d.num}`)}">${icon(l.icon)}<span>${esc(l.name)}</span></button>${badge(l.word,LANE_TONE[l.state])}</li>`).join('');
 for(const l of d.lanes)laneDetails.set(`${l.id}:${d.num}`,l);
 return `<div class="dialog-head"><span class="dialog-icon lane-icon is-${c.state}">${icon(c.icon)}</span><div><h2 id="dialog-title">${esc(c.name)}${maint?'?':''}</h2><p>#${esc(d.num)}${d.head?` · commit <code>${esc(d.head.slice(0,7))}</code>`:''} · Warp Speed review ${esc(exactTime(d.at))}</p></div></div>
 <div class="lane-detail">
  <div class="lane-answer is-${c.state}"><small>${maint?'Answer':'Result'}</small><strong>${esc(maint?c.word.replace(/^./,ch=>ch.toUpperCase()):c.word)}</strong></div>
  <section><h3>Why</h3>${why}</section>
  ${maint?`<p class="lane-note">${c.state==='pass'?'A yes lifts nothing on its own: every other gate must still pass.':'A no holds an approval: the review will not recommend approving until a maintainer would merge it.'} Verdict: <strong>${esc(d.verdict)}</strong>.</p>`:''}
  <section><h3>The decision also rests on</h3><ul class="lane-others">${others}</ul></section>
 </div>
 <footer class="dialog-actions"><button type="button" class="button" data-do="closeModal">Close</button></footer>`;
}
function selfImproveDialog(pr){
 const s=selfState(pr),ended=pr.state!=='OPEN',busy=s.run?.status==='running';
 const draw=()=>`<div class="dialog-head"><span class="dialog-icon">${icon('sparkles')}</span><div><h2 id="dialog-title">Self-improve from #${esc(pr.number)}</h2><p>${ended?`This PR ${landed(pr)?'merged':'closed'}. `:'This PR has not landed yet. '}Self-improve measures where the PR's time went from its archived runs and GitHub, finds stalemates, needless hand-backs, unbatched repairs and other waste, and recommends a fix for each. It changes nothing: tick the fixes you want and Apply makes them in Warp Speed's library or code, tests them and commits locally. It never changes the PR, its repository or GitHub.</p></div></div>
 ${s.run?selfLedger(s.run)+selfFixTable(s.run,pr):''}
 ${(a=>a?`<section class="self-applied"><h4>${a.status==='running'?`Applying ${plural(a.fixes?.length||0,'fix','fixes')}`:'Last apply'}</h4>${runResult(a)}</section>`:'')(applyRuns(pr)[0])}
 ${s.run?runResult(s.run):''}
 <footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Close</button>${(n=>s.run?.status==='completed'?`<button type="button" class="button" data-do="applySelfFixes" data-id="${esc(pr.id)}" data-run="${esc(s.run.id)}" ${!n||applyRuns(pr)[0]?.status==='running'?'disabled':''}>${icon('wrench')}Apply ${n?`${plural(n,'selected fix','selected fixes')}`:'selected fixes'}</button>`:'')(selfPicks.get(s.run?.id)?.size||0)}<button type="button" class="button primary" data-do="startSelfImprove" data-id="${esc(pr.id)}" ${!landed||busy?'disabled':''}>${icon('sparkles')}${s.run?'Run again':'Start Self-improve'}</button></footer>`;
 openModal(draw(),{kind:'dialog wide self-improve',label:'dialog-title',render:draw});
}
const jlRateNote=()=>liveLocal.github?.backoff?`<span class="jl-slow" role="status"><i></i>GitHub rate limit low, refreshing less often</span>`:'';
// One PR chip as Live draws it; the Map tab draws the same chips.
// From CI to E2E a chip names the orb's station and its state, the same as the stage shows; elsewhere the frame's status.
// Hosted stations run side by side, so once one fails the chip names every failed station, then every one still running.
// A PR Warp Speed has run rounds on says what its timeline's latest round box says: R10 Running, R10 CI failed, or
// Outside Running once a push made outside Warp Speed holds the head.
const boxLabel=b=>b.outside?`Outside ${b.text}`:`R${b.no} ${b.text}`;
function chipStatus(f){
 return f.roundBox?boxLabel(f.roundBox):stationStatus(f);
}
// Hosted stations failed on this head, in journey order, by the same rule the status names them.
function failedStations(f){
 if(!(f.station>=JS.ci&&f.station<=JS.e2e))return [];
 return Array.from({length:JS.e2e-JS.ci+1},(_,k)=>JS.ci+k).filter(i=>i!==JS.ready&&JOURNEY_STATIONS[i]?.[1]&&f.subTones?.[i]==='fail'&&!(Boolean(e2eFailedEarlier(f.islands?.[i]))&&!f.islands[i].some(c=>!c.stale&&c.state==='fail')));
}
// What the orb's station is doing, without the round: CI running, PR Advisor failed.
function stationStatus(f){
 if(f.upstream||!(f.station>=JS.ci&&f.station<=JS.e2e))return f.status;
 // Exit draft is a step Warp Speed takes once the rest is green, not a check that runs or fails.
 const hosted=Array.from({length:JS.e2e-JS.ci+1},(_,k)=>JS.ci+k).filter(i=>i!==JS.ready&&JOURNEY_STATIONS[i]?.[1]),name=i=>JOURNEY_STATIONS[i][1];
 // The chip reports this head's round; a failure only on an earlier head stays in the station's history.
 const old=i=>Boolean(e2eFailedEarlier(f.islands?.[i]))&&!f.islands[i].some(c=>!c.stale&&c.state==='fail');
 const failed=hosted.filter(i=>f.subTones?.[i]==='fail'&&!old(i)),running=hosted.filter(i=>!failed.includes(i)&&f.islands?.[i]?.some(c=>!c.stale&&!c.waiting&&c.state==='run'));
 if(failed.length||running.length>1||running.length&&old(f.station))return [failed.length&&`${failed.map(name).join(', ')} failed`,running.length&&`${running.map(name).join(', ')} running`].filter(Boolean).join(' · ');
 if(old(f.station))return `${name(f.station)} ${f.idle?'waiting':'running'}`;
 if(f.approval&&f.station===JS.ci)return `${name(JS.ci)} awaits approval`;
 const t=f.subTones?.[f.station],word=f.tone==='ruby'||t==='fail'?'failed':f.tone==='emerald'||t==='pass'?'passed':f.idle?'waiting':'running';
 return `${JOURNEY_STATIONS[f.station][1]} ${word}`;
}
/* The latest round box of the PR's timeline, {no,text}: what the timeline drew last, else the same rules without the
   push history (the timeline loads that only for a PR it shows): running, interrupted, how its Goal ended, finished. */
const tlHeads=new Map();
function roundBox(pr){
 const starts=prStarts(pr);if(!starts.length)return null;const no=roundCount(starts)||1;
 const drawn=tlHeads.get(pr.id);if(drawn?.no===no&&drawn.text&&drawn.key===lapsKey(pr))return drawn;
 const run=starts.at(-1).run;
 if(run.status==='running')return {no,kind:'run',text:'Running'};
 // Without the drawn timeline, the same rules: a push after the run ended is outside Warp Speed, and an open head reads
 // as its stations do.
 const pushed=Date.parse((lapsCache.get(pr.id)?.data?.laps||[]).find(l=>l.oid===pr.headRefOid)?.at),outside=Number.isFinite(pushed)&&pushed>=starts.at(-1).a&&Date.parse(run.finishedAt)<pushed;
 const hs=headNow(pr);if(hs)return {no,...(outside&&{outside:true}),kind:hs.verdict.kind,text:hs.verdict.text};
 if(run.status==='stopped')return {no,kind:'interrupt',text:'Interrupted'};
 if(run.goal?.end){const [kind,text]=goalEndBox(run.goal.end);return {no,kind,text};}
 return run.status==='failed'?{no,kind:'fail',text:'Failed'}:{no,kind:'done',text:'Finished'};
}
// The round box as a status chip, in the colors the timeline gives its kind.
function roundChip(pr){
 const box=pr.state==='OPEN'&&!pr.issue&&!pr.watch?roundBox(pr):null;if(!box)return '';
 return `<button type="button" class="link-button round-chip" data-do="followLive" data-id="${esc(pr.id)}" title="Open this PR's live journey">${badge(boxLabel(box),{run:'purple',fail:'red',pass:'green',wait:'amber'}[box.kind]||'muted')}</button>`;
}
const headWhy=hs=>[...HEAD_STATIONS.filter(k=>hs.stations[k]?.state==='failed').map(k=>`${HEAD_NAMES[k]} failed`),...hs.blockers.map(b=>b.text)].join('. ')||hs.verdict.text;
const MOTION_TONE={ruby:'red',emerald:'green',amethyst:'purple',topaz:'amber',sapphire:'blue'};
// Who acts next, one value per group the PRs fall into.
const PR_NEXT_COL={you:'You',motion:'Warp Speed',watching:'Other agent',waiting:'Others'};
const PR_SORTS=[['pr','Pull request'],['round','Round'],['station','Station'],['status','Status'],['time','Duration'],['test','Testing'],['next','Next']];
/* The PR's before and after test, in the list: running, its result to open, or a start. Reads only the saved test folder. */
// The author's latest PR comment carrying pictures uploaded to GitHub: two or more is the before and after, one is half of it.
const PICTURE=/<img\b[^>]*\bsrc="https:\/\/(?:github\.com\/user-attachments|[\w.-]*githubusercontent\.com)\/|!\[[^\]]*\]\(https:\/\/(?:github\.com\/user-attachments|[\w.-]*githubusercontent\.com)\//gi;
const testPosted=pr=>{const who=String(pr.author?.login||'').toLowerCase();
 const c=who?(pr.comments||[]).map(c=>({...c,pictures:(String(c.body||'').match(PICTURE)||[]).length})).filter(c=>c.pictures&&String(c.author?.login||'').toLowerCase()===who).at(-1):null;
 const t=pr.testingPosted;
 return c||(t?.url?{url:t.url,createdAt:t.at,pictures:0}:null);};
const postedMark=c=>{if(!c)return '';const half=c.pictures<2,say=!c.pictures?`Test comment posted on the PR ${relative(c.createdAt)}: add the before and after pictures to it`:half?`Only one picture posted on the PR ${relative(c.createdAt)}: add the other`:`Before and after posted on the PR ${relative(c.createdAt)}`;
 return `<a class="mc-posted${half?' half':''}" href="${esc(c.url||'')}" target="_blank" rel="noreferrer" title="${esc(say)}" aria-label="${esc(say)}">${icon(half?'alert':'check')}</a>`;};
function testCell(pr){
 if(pr.issue||pr.state!=='OPEN'||pr.watch||!state.capabilities?.beforeAfter)return {rank:-1,html:'<span class="mc-none">–</span>'};
 if(evidenceRun(pr))return {rank:3,html:`<span class="mc-test run" role="status" title="Before and after test running">${icon('camera')}<span>Testing</span><i class="mc-dots" aria-hidden="true"><b></b><b></b><b></b></i></span>`};
 const t=testingFor(pr),n=t?.images?.length||0,posted=testPosted(pr);
 if(posted&&!n&&!t?.comment)return {rank:2.5,html:postedMark(posted)};
 if(n||t?.comment)return {rank:posted?2.5:2,html:`${posted?'<span class="mc-test-pair">':''}<button type="button" class="button small mc-test done" data-do="openTesting" data-id="${esc(pr.id)}" title="${esc(`Test result saved${n?`: ${plural(n,'picture')}`:''}${t.comment?' and a comment':''}`)}">${icon('camera')}View</button>${posted?`${postedMark(posted)}</span>`:''}`};
 if(t?.problem)return {rank:1,html:`<button type="button" class="button small mc-test none" data-do="openTesting" data-id="${esc(pr.id)}" title="Tested, no pictures. Open to see why.">${icon('camera')}No pictures</button>`};
 return {rank:0,html:pr.isDraft?'<span class="mc-none">–</span>':`<button type="button" class="button small mc-test start" data-do="runEvidence" data-id="${esc(pr.id)}" ${isBusy([pr.repo],[pr.id])?'disabled':''} title="Run the scenario the PR changes on its base and on its head and save the pictures and a comment, then post the comment on the PR.">${icon('camera')}Start testing</button>`};
}
function activePRLabel(run,pr){
 if(run.kind==='nudge')return run.action==='nudge'?'Diagnosing':'Explaining';
 if(run.goal?.state==='waiting')return 'Waiting on GitHub';
 if(run.issueTask==='implement'){
  const existing=Date.parse(pr.createdAt)<Date.parse(run.startedAt)||
   run.issueShortlist?.issues?.some(i=>i.pr?.number===pr.number&&i.pr.action==='continued');
  return existing?'Repairing':'Building';
 }
 return ['goal','repair','autopilot','chain','fix'].includes(run.action)?'Repairing':'Working';
}
/* One set of columns for every open PR. Only one round runs at a time, so it has one status: where its journey stands and
   how that station is doing. The round number carries how the round ended. keys are what each column sorts by. */
function prColumns(pr,gid,order){
 const f=livePRFrame(pr);
 const box=pr.state==='OPEN'&&!pr.issue&&!pr.watch?(f?f.roundBox:roundBox(pr)):null,last=box&&prStarts(pr).at(-1),run=last?.run||{},live=run.status==='running',hs=box&&!live?headNow(pr):null;
 // A verdict on this head that the last round's ending no longer matches is explained from the head.
 const stale=hs&&(hs.verdict.kind==='pass'||PASSED_END.has(run.goal?.end?.kind)||run.goal?.end?.head!==pr.headRefOid);
 const end=live||stale?null:run.goal?.end;
 const recentGoal=pr.state==='OPEN'&&runsForPR(pr).find(r=>['goal','launch'].includes(r.action)&&!sideRun(r)),latestEnd=recentGoal?.goal?.end;
 const candidate=latestEnd?.kind==='blocked'&&latestEnd.head===pr.headRefOid&&recentGoal.permissions?.publish&&(latestEnd.publication||savedRepairCommit(recentGoal,pr));
 const handoff=recentGoal?.prNext?.[pr.number],publicationOwner=candidate&&savedPublicationBlocker(handoff);
 const publicationHold=publicationOwner==='upstream'?'Waiting on upstream fix':publicationOwner==='maintainer'?'Waiting on maintainer':'';
 const saved=candidate&&!publicationHold;
 const hook=saved&&publicationHookBlocker(handoff),gate=reviewGateHandoff(pr,recentGoal);
 const gateDetail=gate&&[gate.summary,gate.reason].filter((text,i,list)=>text&&list.indexOf(text)===i).join(' ');
 const why=(publicationHold||hook?handoff.reason:saved?(latestEnd.publication?latestEnd.reason:`Repair ${saved.slice(0,12)} is saved locally and awaits guarded publication.`):gateDetail||end?.reason)||(hs&&hs.verdict.kind!=='pass'?headWhy(hs):'')||(run.status==='failed'?run.error:'');
 const localBlock=end?.kind==='blocked'&&run.prNext?.[pr.number]?.outcome==='tooling';
 const nx=prNext(pr),active=runsForPR(pr).filter(r=>r.status==='running'&&!sideRun(r));
 const working=active.find(r=>r.kind!=='nudge')||active[0],wait=!working&&!saved&&!localBlock&&upstreamWait(pr,state.monitor?.prs?.[pr.id]);
 const dependencies=publicationHold?latestEnd.dependsOn:end?.dependsOn;
 const refs=!saved&&dependencies?.length?dependencies.map(number=>({repo:pr.repo,number})):wait?.refs||[];
 const deps=refs.map(ref=>`<a href="https://github.com/${esc(ref.repo)}/pull/${esc(ref.number)}" target="_blank" rel="noopener noreferrer" title="The upstream fix this PR is waiting for.">${ref.repo===pr.repo?'':esc(ref.repo)}#${esc(ref.number)} ${icon('external')}</a>`).join(' and ');
 const failed=failingChecks(pr);
 const waitingFor=working?.goal?.state==='waiting'?working.goal.waitingFor:'';
 const activeDetail=waitingFor||(failed.length?`${plural(failed.length,'check')} failed on published head`:f?stationStatus(f):'');
 const hookDetail=hook==='validation-setup'?'The isolated runner failed lint on main and needs the SDK and build outputs.':hook==='cache-write'?'The pre-push hook could not write its validation cache.':hook?'The isolated pre-push hook needs a complete validation cache.':'';
 const next=working?esc(clipText(activeDetail,140)):wait?deps?`Waiting for ${deps} to land`:esc(clipText(wait.reason.split(/\.\s/)[0],140)):deps?`Next round when ${deps} lands`:gate?`<a href="${esc(gate.url)}" target="_blank" rel="noopener noreferrer">Advisor run ${icon('external')}</a> · ${esc(clipText(gate.summary,130))}`:hookDetail||esc(clipText(why,saved||localBlock?140:70));
 const nextOwner=!working&&gate?(gate.incomplete?'GitHub':'Maintainer'):!working&&saved?'Warp Speed':gid==='motion'&&!nx.running&&nx.owner==='CI'?'GitHub':PR_NEXT_COL[gid]||'–';
 // The station is the one the status is about: the first that failed, else where the journey stands.
 const st=f?failedStations(f)[0]??f.station:-1,at=f&&JOURNEY_STATIONS[st],said=f?stationStatus(f):'';
 // A failure the Goal traced to the base branch on this head is not this PR failing: it waits on the base like the others.
 const outside=f&&/\bfailed\b/i.test(said)&&(end?.head===pr.headRefOid&&/outside this PR/i.test(end.reason||'')||/failures outside this PR/i.test(nextAction(pr).label||''));
 const status=working?activePRLabel(working,pr):publicationHold||(hook?'Pre-push setup blocked':saved?latestEnd.publication?'Publication blocked':'Repair saved locally':gate?gate.incomplete?'Advisor incomplete':'Waiting on maintainer':localBlock?'Repair blocked':wait?wait.label:outside?`fails on ${pr.baseRefName||'main'} too`:at&&said.startsWith(`${at[1]} `)?said.slice(at[1].length+1):said);
 const end2=box&&!live?Date.parse(run.finishedAt||run.updatedAt):Date.now(),took=box?end2-Date.parse(last.a):-1;
 const none='<span class="mc-none">–</span>',tc=testCell(pr);
 const no=box?`<button type="button" class="link-button round-chip" data-do="followLive" data-id="${esc(pr.id)}" title="Round ${esc(box.no)}: ${esc(box.text)}. Open this PR's journey">${live?'<span class="jl-live-dot" aria-label="Running"></span>':''}<b>${box.outside?'Outside':`R${box.no}`}</b></button>`:none;
 return {keys:{pr:pr.number,round:box?Number(box.no)||0:-1,station:st,status:status||'',time:took,test:tc.rank,next:order},html:`<div class="motion-cells">
  <div class="mc mc-no" data-k="Round">${no}</div>
  <div class="mc mc-station" data-k="Station">${at?`<button type="button" class="link-button station-link" data-do="followJourney" data-id="${esc(pr.id)}" title="Play this PR's journey from the start to ${esc(at[1])}">${icon(at[0])}<span>${esc(at[1])}</span></button>`:none}</div>
  <div class="mc mc-status" data-k="Status">${status?badge(status[0].toUpperCase()+status.slice(1),working?'purple':candidate||gate||localBlock||wait||outside?'amber':/\bfailed\b/i.test(status)?'red':MOTION_TONE[f.tone]||'muted'):none}${next?`<span class="round-dep" title="${esc(working?activeDetail:wait?.reason||why||'')}">${next}</span>`:''}</div>
  <div class="mc mc-time ${live?'running':''}" data-k="Duration">${box?esc(duration(last.a,live?null:run.finishedAt||run.updatedAt)):none}</div>
  <div class="mc mc-test-col" data-k="Testing">${tc.html}</div>
  <div class="mc mc-next" data-k="Next"><span title="${esc(!working&&(saved||gate)?why:nx.detail||'')}">${esc(nextOwner)}</span>${nextActs(pr,nx)}</div>
 </div>`};
}
function prHead(){
 const s=ui.prSort||{};
 return `<div class="motion-head" role="row"><span></span>${PR_SORTS.map(([k,l])=>`<button type="button" class="mh-sort ${s.key===k?'on':''}" data-do="prSort" data-k="${k}" aria-sort="${s.key===k?(s.dir>0?'ascending':'descending'):'none'}">${esc(l)}${s.key===k?icon(s.dir>0?'up':'down'):''}</button>`).join('')}<span></span></div>`;
}
/* Looping: the same failure came back round after round across the PR's Goals, so its rounds work and push without
   getting closer to ready for review. Dispatches, reruns, merges and the Advisor's re-review after each push are a
   Goal's normal steps, not a failure that came back, so they are not counted. */
const LOOP_ROUNDS=3,LOOP_STEP=/^(dispatch E2E|rerun failed jobs|Overruled hand-back|merge conflict|Advisor after CI$)/;
function prLoop(pr){
 if(!pr||pr.issue||pr.state!=='OPEN')return null;
 const runs=runsForPR(pr).filter(r=>r.kind==='command'&&prWork(r)&&r.goal?.rounds?.length);
 const rounds=runs.flatMap(r=>r.goal.rounds.map(g=>({...g,run:r}))).filter(g=>g.signature&&!LOOP_STEP.test(g.signature)&&Date.now()-Date.parse(g.at)<3*864e5).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 const counts=new Map();for(const g of rounds)counts.set(g.signature,[...(counts.get(g.signature)||[]),g]);
 const [signature,same]=[...counts].sort((a,b)=>b[1].length-a[1].length||Date.parse(b[1].at(-1).at)-Date.parse(a[1].at(-1).at))[0]||[];
 if(!same||same.length<LOOP_ROUNDS)return null;
 // A Goal started with new direction after the last repeat is a different approach; it loops again only if the failure recurs.
 if(state.runs.some(r=>r.kind==='command'&&prWork(r)&&String(r.direction||'').trim()&&runCoversPR(r,pr)&&Date.parse(r.startedAt)>Date.parse(same.at(-1).at)))return null;
 // Over once the failure clears on the current head: its E2E passed, or none of the checks it named fail there.
 if(/^E2E /.test(signature)){const m=dispatchMembers(pr);if(m.length&&m.every(x=>x.state==='passed'))return null;}
 else if(!signature.split(', ').some(n=>(pr.statusCheckRollup||[]).some(c=>c.name===n&&/FAIL|ERROR|TIMED_OUT/.test(c.conclusion||c.state||''))))return null;
 const running=runsForPR(pr).find(r=>r.status==='running'&&r.kind==='command'&&prWork(r));
 return {signature,rounds:same.length,heads:[...new Set(same.map(g=>String(g.head||'').slice(0,7)).filter(Boolean))],since:same[0].at,run:running||null};
}
const loopText=l=>`${l.signature.replace(/^E2E fails only on this PR: /,'E2E ')} failed the same way in ${l.rounds} rounds${l.heads.length>1?` on ${l.heads.length} pushes`:''} over ${tlDur(Date.now()-Date.parse(l.since))}`;
const loopBanner=pr=>{const l=prLoop(pr);if(!l)return '';
 return `<div class="jl-tl-loop" role="status"><span class="jl-tl-loop-icon">${icon('cycle')}</span><p><b>Looping</b>${esc(loopText(l))}. More rounds of the same repair are unlikely to clear it.</p>${l.run?`<button type="button" class="button small danger" data-do="stopRun" data-id="${esc(l.run.id)}" title="Stop the running Repair on #${pr.number}. Nothing on GitHub is undone.">${icon('stop')}Stop the loop</button>`:'<small>No Repair is running on it now.</small>'}</div>`;};
// An outside push's chip takes its status's color, as its timeline header does, not the journey's verdict on the head.
const BOX_TONE={run:'amethyst',fail:'ruby',pass:'emerald',wait:'topaz'};
function livePick(e,on,attrs){const s=isReadyNow(e.pr)&&!e.frame.roundBox?'Passed':chipStatus(e.frame),watched=e.pr.watch&&e.pr.state==='OPEN',tone=e.frame.roundBox?.outside&&BOX_TONE[e.frame.roundBox.kind]||e.frame.tone;return `<span class="jl-pick-wrap"><button class="jl-pick tone-${tone} ${e.frame.idle?'idle':''} ${on?'on':''}" ${attrs} aria-pressed="${on}">${gemDot(tone,e.frame.fresh?'pulse':'')}<b>#${e.pr.number}</b><span>${esc(s)}</span>${(()=>{const l=prLoop(e.pr);return l?`<small class="jl-loop-tag" title="${esc(`Looping: ${loopText(l)}.`)}">${icon('cycle')}looping</small>`:'';})()}${watched?`<small class="jl-watch" title="Watch only: another agent owns this PR, so Warp Speed does not act on it.">${icon('eye')}watching</small>`:''}${!watched&&e.frame.idle?`<small class="jl-idle">idle${e.frame.idleFor?` ${e.frame.idleFor}`:''}</small>`:''}${pickTest(e.pr)}</button>${pickMenu(e.pr)}</span>`;}
// The chip's testing mark: running, pictures saved, or a test that saved no pictures.
function pickTest(pr){
 if(pr.issue)return '';
 if(evidenceRun(pr))return `<small class="jl-test run" title="Before and after test running">${icon('camera')}</small>`;
 const t=testingFor(pr);if(!t)return '';
 if(t.images?.length)return `<small class="jl-test done" title="Test result saved: ${esc(plural(t.images.length,'picture'))}${t.comment?' and a comment':''}">${icon('camera')}</small>`;
 return t.problem?`<small class="jl-test none" title="Tested, no pictures: open to see why">${icon('camera')}</small>`:'';
}
// Hovering a chip offers its test result and the PR on GitHub. The menu is fixed under the chip, so a panel that clips
// its overflow does not cut it off.
document.addEventListener('pointerover',e=>{const w=e.target.closest?.('.jl-pick-wrap');if(!w||w.contains(e.relatedTarget))return;const m=w.querySelector('.jl-pick-menu'),r=w.getBoundingClientRect();if(!m)return;m.style.setProperty('--menu-x',`${Math.min(r.left,innerWidth-190)}px`);m.style.setProperty('--menu-y',`${r.bottom+4}px`);});
function pickMenu(pr){
 const t=!pr.issue&&testingFor(pr),has=t&&(t.images?.length||t.comment||t.problem);
 return `<span class="jl-pick-menu" role="menu">${has?`<button type="button" role="menuitem" data-do="openTesting" data-id="${esc(pr.id)}">${icon('camera')}View test result</button>`:''}${pr.url?`<a role="menuitem" href="${esc(pr.url)}" target="_blank" rel="noopener noreferrer">${icon('github')}Open on GitHub</a>`:''}</span>`;
}
// A project whose PRs have no gate at PR Advisor (no Advisor workflow on its branch) leaves that station off its journey.
/* Stations a project's PRs never reach leave its journey: PR Advisor when no PR has a review gate, and CodeRabbit when
   none shows CodeRabbit at all (no config on the branch, no check, review or thread). A gate Warp Speed could not assess
   keeps its station, and the station returns once a PR shows the activity. */
const RABBIT=/^coderabbit(?:ai)?(?:\[bot\])?$/i;
const rabbitSeen=pr=>(pr.readiness?.rows||[]).some(r=>r.id==='coderabbit'||r.id==='findings'&&r.tally?.rabbit>0)
 ||(pr.statusCheckRollup||[]).some(c=>/coderabbit/i.test(c.name||c.context||''))||(pr.reviews||[]).some(r=>RABBIT.test(r.author?.login||''));
function stationsUnused(p){
 const read=p?projectPRs(p).filter(x=>x.readiness?.rows?.length):[],out=new Set();
 if(!read.length)return out;
 if(!read.some(x=>x.readiness.rows.some(r=>STATION_OF(r)===JS.review&&r.id!=='human')))out.add(JS.review);
 if(!projectPRs(p).some(rabbitSeen))out.add(JS.rabbit);
 // Image builds and E2E are a project's own workflows: a project none of whose PRs ever reported them has no such station.
 // E2E jobs that only run among a project's CI checks (Kubernetes' Prow e2e jobs) are CI, not a station of their own.
 // A station whose checks every PR skipped (a path-filtered job) never ran for the project either.
 const has=test=>read.some(x=>x.readiness.rows.some(r=>r.state!=='skipped'&&test(r)));
 if(p.images===false||!has(r=>IMAGE_ROWS.includes(r.id)))out.add(JS.images);
 if(!p.e2e&&!has(r=>r.id==='dispatch'))out.add(JS.e2e);
 // A project whose PRs open ready for review never leaves draft.
 if(!projectPRs(p).some(x=>x.isDraft||x.readiness?.rows?.some(r=>r.id==='promotion'&&r.applicability==='required')))out.add(JS.ready);
 return out;
}
function journeyLive({compact=false,project=null}={}){
 // Leaving draft is an event on the line, not a station the PR waits at.
 const live=compact?liveEntries(project,{all:true}):journeyResolve(),isLive=compact||jl.mode==='live',moving=live.filter(e=>e.motion).length;
 if(compact&&!live.length)return '';
 // A launch that opened its PR hands the selection to that PR; anything else gone falls back to the first entry.
 if(isLive&&!live.some(e=>e.pr.id===jl.livePr)){const was=jl.livePr.startsWith('issue:')&&jl.livePr.slice(6),pr=was&&live.find(e=>!e.issue&&linkedIssues(e.pr).some(c=>c.url===was||`https://github.com/${e.pr.repo}/issues/${c.number}`===was));jl.livePr=(pr||live[0])?.pr.id||'';}
 const entry=live.find(e=>e.pr.id===jl.livePr);
 // Each project shows the stations its PRs pass through; the guide's demo shows them all.
 jlHidden=new Set([JS.ready,...(isLive?stationsUnused(compact?project:project||(entry&&!entry.issue?projectOf(entry.pr):null)):[])]);
 const m=isLive?null:JOURNEY_MODES[jl.mode],frames=isLive?[]:journeyScenes[jl.mode];
 const arcs=isLive?[]:m.arcs;
 const facts=isLive?[entry?.pr.headRefOid?jlCommitFact(entry):'',entry?.pr.state==='OPEN'?jlLapsFact(entry.pr,entry.frame?.round===entry.pr.headRefOid):'',entry?.run?.permissions?`<span class="jl-fact ${entry.run.permissions.publish?'':'off'}"><i></i>${entry.run.permissions.publish?'May push repairs':'Stays local'}</span>`:'']:m.facts.map(t=>`<span class="jl-fact"><i></i>${t}</span>`);
 const tab=(key,kicker,label,active,extra='')=>`<button role="tab" class="jl-tab ${key==='live'?'live-tab':''} ${active?'active':''}" aria-selected="${active}" data-do="jlMode" data-mode="${key}">${key==='live'?'<i class="jl-live-dot"></i>':`<i class="jl-tab-gem"></i>`}<span><strong>${label}</strong><small>${kicker}${extra}</small></span><i class="jl-tab-bar"><b></b></i></button>`;
 const tabs=compact?'':`<div class="jl-tabs" role="tablist" aria-label="Journey modes">${live.length?tab('live','Live signal','Your PRs',isLive,` · ${live.length}`):''}${Object.entries(JOURNEY_MODES).map(([k,v])=>tab(k,v.kicker,v.label,k===jl.mode)).join('')}</div>`;
 const at=jlRoots.get('guide')?.orbAt??0,rp=jlRoots.get('guide')?.replay;
 // A refresh mid-replay rebuilds this markup; starting in the replay state keeps the ticket footer from flashing.
 const replayingNow=isLive&&entry&&rp?.num===entry.frame.num?rp:null,parNow=isLive&&entry&&!replayingNow&&jlRoots.get('guide')?.par?.num===entry.frame.num;
 const controls=isLive?`<div class="jl-picker" role="group" aria-label="Live PRs">${live.map(e=>livePick(e,e.pr.id===jl.livePr,`data-do="jlLivePick" data-id="${esc(e.pr.id)}"`)).join('')}</div>
   <span class="jl-count">${jlRateNote()||(liveLocal.observedAt?`Local activity checked ${relative(liveLocal.observedAt)}`:'Checking local activity…')}</span>
`
  :`<div class="jl-buttons"><button class="icon-button" data-do="jlBack" aria-label="Previous step">${icon('left')}</button><button class="jl-play" data-do="jlToggle"></button><button class="icon-button" data-do="jlNext" aria-label="Next step">${icon('right')}</button></div>
   <div class="jl-dots">${frames.map((_,i)=>`<button data-do="jlJump" data-step="${i}" aria-label="Step ${i+1}"></button>`).join('')}</div>
   <span class="jl-count"></span>`;
 const tl=isLive&&entry?jlTimeline(entry.pr,entry.run):'',agentTone=isLive&&entry?jl.agentTone.get(entry.pr.id):null;
 return `<section class="jl jl-journey panel ${compact?'compact':''}" id="journey-live" data-key="guide" data-project="${esc(project?.id||'')}" aria-label="${isLive?'Live PR journey':'Animated PR journey'}">
 ${compact?`<header class="jl-compact-head"><span class="jl-live-dot ${moving?'':'quiet'}"></span><strong>Journey</strong>${window.webkit?.messageHandlers?.warpSpeedJourney?`<button class="button ghost small jl-native-view" data-do="nativeJourney">${icon('compass')}Native view</button>`:''}</header>`:`<header class="jl-intro"><small>The journey</small><h2>From issue to main.</h2><p>${live.length?'Your PRs in motion appear first, placed by their real stage. The levels after them are a simulation that shows how each mode moves a change toward main.':'Watch one change travel from an issue, through local changes and checks, CI, review and the merge queue, to main. When a review finds something, the PR goes back and tries again. This is a simulation, so nothing on GitHub changes.'}</p></header>`}
 ${tabs}
 <div class="jl-stage mode-${isLive?'live':jl.mode} ${isLive&&entry?.frame.idle?'idle':''} ${parNow?`in-par ${jlRoots.get('guide').par.busy.length?'forked':''}`:''} ${replayingNow?`replaying ${replayingNow.diffOn?'diff-on':''}`:''}" ${replayingNow?`data-tone="${replayingNow.tone}"`:''} style="--pos:${jlFrac(at)*100};--par-x:${parNow?jlRoots.get('guide').par.x:jlFrac(JS.images)*100}${agentTone?`;--agent-hue:${agentTone.hue};--agent-l:${52+agentTone.k*7}%`:''}"><span class="jl-glow" aria-hidden="true"><i></i></span>
  <div class="jl-top"><div class="jl-facts">${facts.join('')}</div>${isLive?jlReplayButton(entry):`<span class="jl-level">${m.kicker} · simulation</span>`}</div>
  ${jlTrack({key:'guide',arcs,at,chain:jl.mode==='chain'&&!isLive,extra:isLive&&entry&&!entry.issue?jlDoneBadge(entry.pr,entry.run):''})}
  <div class="jl-caption" aria-live="polite"><h3></h3><p></p></div>
  ${isLive&&live.some(e=>e.frame.step||liveFailing(e)||agentStopped(e)||e.pr?.watch)?`<div class="jl-ask" hidden><b class="jl-watching" hidden>${icon('eye')}Watch only · another agent owns this PR</b><b class="jl-halt" hidden></b><small></small></div>`:''}
  ${isLive&&entry&&!entry.issue?jlInstruments(entry.pr,entry.run):''}
  ${tl}
  <div class="jl-controls ${isLive?'live':''}">${controls}</div>
 </div>
</section>`;
}
const harnessCache=new Map();
const harnessProject=pr=>state.projects.find(p=>p.repo.toLowerCase()===String(pr.repo||'').toLowerCase());
function harnessLoad(id){
 const hit=harnessCache.get(id);if(hit&&(hit.loading||Date.now()-hit.at<5*60*1000))return hit;
 const next={loading:true,at:Date.now(),data:hit?.data||null};harnessCache.set(id,next);
 api('/api/harness?project='+encodeURIComponent(id)).then(d=>{harnessCache.set(id,{at:Date.now(),data:d});},()=>{harnessCache.set(id,{at:Date.now(),data:hit?.data||null,error:true});}).finally(()=>{
  for(const el of document.querySelectorAll(`.jl-harness[data-project="${CSS.escape(id)}"]`)){const pr=state.prs.find(x=>x.id===el.dataset.pr);if(pr)el.outerHTML=prHarness(pr);}
  if(document.querySelector(`[data-harness-wait="${CSS.escape(id)}"]`))render();
 });
 return next;
}
// The run's agent, then the three skill layers it reads: Warp Speed, the project adapter, and the repository's own guidance.
function prHarness(pr){
 if(pr.watch&&pr.state==='OPEN')return '';
 const p=harnessProject(pr);if(!p)return '';
 const h=harnessLoad(p.id),d=h.data,run=runsForPR(pr).find(r=>r.kind==='command'&&r.agent&&!r.issueTask);
 const agent=run?runAgentLabel(run)||AGENT_NAMES[run.agent]||'Agent':AGENT_NAMES[selectedAgent()];
 const agentNote=run?`${(ACTIONS[runAction(run)]?.label||'Run')} ${relative(run.startedAt)}`:'Next run';
 const head=`<div class="jl-harness" data-project="${esc(p.id)}" data-pr="${esc(pr.id)}" aria-label="Harness">
  <span class="jl-h-kicker">${icon('layers')}Harness</span>
  <div class="jl-h-step agent"><small>Agent</small><div class="jl-h-doc static"><b>${esc(agent)}</b><small>${esc(agentNote)}</small></div></div>`;
 if(!run)return `${head}<i class="jl-h-arrow" aria-hidden="true"></i><div class="jl-h-step inherited"><small>Used</small><div class="jl-h-chips"><span class="muted">Shows what the run reads once it starts.</span></div></div></div>`;
 // Only what this run read: Warp Speed's docs and skills, its standing instructions, and the repository's own guidance.
 const reads=runReads(run)||'',used=runSkills(run),opened=id=>reads.includes(`library/${id}`);
 const doc=(x,kind)=>`<button type="button" class="jl-h-doc" data-do="harnessDoc" data-project="${esc(p.id)}" data-id="${esc(x.id)}" title="${esc(`${x.description}\n\n${x.path}\nUpdated ${exactTime(x.updatedAt)}`)}"><b>${esc(x.name||x.title)}</b><small>${esc(x.title&&x.title!==x.name?x.title:kind)}</small></button>`;
 const standing=run.standing&&(state.standing||[]).find(s=>s.id===run.standing);
 const standingChip=standing?`<button type="button" class="jl-h-chip" data-do="showStanding" data-id="${esc(standing.id)}" title="Standing instructions sent with this run's prompt. Show them">${skillSrc({kind:'warpspeed',label:'Standing'})}${esc(standing.label)}</button>`:'';
 const docs=[d?.warpspeed&&opened(d.warpspeed.id)&&doc(d.warpspeed,'Warp Speed skill'),d?.adapter&&opened(d.adapter.id)&&doc(d.adapter,'Project adapter')].filter(Boolean).join('');
 const added=(d?.added||[]).filter(s=>used.has(s.name)||opened(s.id)).map(s=>`<button type="button" class="jl-h-chip" data-do="harnessDoc" data-project="${esc(p.id)}" data-id="${esc(s.id)}" title="${esc(`${skillOrigin(d,s.name).tip}\n\n${s.description||s.id}`)}">${skillSrc(skillOrigin(d,s.name))}${esc(s.name.replace(/^nemoclaw-/,''))}</button>`).join('');
 const inh=d?.inherited,addedNames=new Set((d?.added||[]).map(s=>s.name));
 const repoChips=!inh?'':`${inh.agents&&/(^|[\s/'"])AGENTS\.md\b/.test(reads)?`<button type="button" class="jl-h-chip agents" data-do="harnessDoc" data-project="${esc(p.id)}" data-path="AGENTS.md" title="Repository-wide agent instructions">AGENTS.md</button>`:''}${inh.skills.filter(s=>used.has(s.name)&&!addedNames.has(s.name)).map(s=>`<button type="button" class="jl-h-chip" data-do="harnessDoc" data-project="${esc(p.id)}" data-path="${esc(s.path)}" title="${esc(`Inherited from ${p.repo}\n\n${s.description||s.path}`)}">${skillSrc({kind:'project',label:'Project'})}${esc(s.name.replace(/^nemoclaw-/,''))}</button>`).join('')}`;
 const warpspeedPart=docs+(standingChip||added?`<div class="jl-h-chips added">${standingChip}${added}</div>`:'');
 const none=run.status==='running'?'Nothing read yet.':'Nothing recorded.';
 return `${head}
  <i class="jl-h-arrow" aria-hidden="true"></i>
  <div class="jl-h-step"><small>Warp Speed</small>${!d?'<span class="muted">…</span>':warpspeedPart||`<span class="muted">${none}</span>`}</div>
  <i class="jl-h-arrow" aria-hidden="true"></i>
  <div class="jl-h-step inherited"><small>From ${esc(p.repo)}</small><div class="jl-h-chips">${!d?`<span class="muted">${h.error?'Could not read repository guidance.':'Reading repository guidance…'}</span>`:repoChips||`<span class="muted">${none}</span>`}</div></div>
 </div>`;
}
// Explain is offered once CI has failed and no run is working on the PR.
const liveFailing=e=>!e.issue&&e.pr.state==='OPEN'&&prSignals(e.pr).ci.failed>0&&e.run?.status!=='running';
const RUN_END={rfr:'reached ready for review',blocked:'stopped',draft:'waited at draft',cap:'hit the round limit',budget:'used the PR round budget',stuck:'hit the same failure again',unmet:'did not meet the definition of done',spend:'hit the spending limit',merged:'saw it merge',closed:'saw it close'};
const runEndLabel=r=>`Last agent ${r.status==='stopped'?'was interrupted':r.goal?.end?RUN_END[r.goal.end.kind]||'ended':r.status==='failed'?'errored':'finished'}`;
const runEndAt=r=>Date.parse(r.finishedAt||r.lastActivityAt||r.startedAt);
// No agent is working on an open PR that is not all green: the last one ended, so a new Goal is the user's step.
function agentStopped(e){
 const pr=e.pr;if(e.issue||!pr||pr.state&&pr.state!=='OPEN'||pr.watch)return null;
 // A PR waiting on another open PR or issue has no step for anyone here; Warp Speed carries the Goal on when that closes.
 if(pr.dependsOn?.head===pr.headRefOid&&!pr.dependsOn.carried&&pr.dependsOn.numbers?.length)return null;
 const mine=runsForPR(pr).filter(r=>r.kind==='command'&&r.startedAt);if(mine.some(r=>r.status==='running'))return null;
 const f=e.frame||{},run=mine.sort((a,b)=>Date.parse(b.startedAt)-Date.parse(a.startedAt))[0];if(!run)return null;
 // An interrupted agent left its journey unfinished: checks still running have no one to act on them unless only reviewers are left.
 const cut=run.status==='stopped'&&!/^Reviewer/.test(nextAction(pr)?.owner||''),failing=f.tone==='ruby'||liveFailing(e)||f.marks?.includes('bad');
 if(!cut&&!failing)return null;
 const why=run.goal?.end?.reason||run.prNext?.[pr.number]?.reason||(run.status==='stopped'?'It was stopped before it finished.':'');
 return {run,at:runEndAt(run),label:runEndLabel(run),why,failing};
}
const EXPLAIN_MAIN={failing:'Also fails on',passing:'Passes on',pending:'Running on','not-run':'Not run on',gate:'Review gate, not compared with'};
const EXPLAIN_AGENT={'wait-upstream':'blocked upstream','wait-maintainer':'waiting on a maintainer','retry-repair':'worth another Repair','comment':'needs a maintainer comment','close':'superseded and ready to close','wait-review':'waiting for review','mark-ready':'ready to mark for review'};
// The pushed commit a local repair round started from; its failure is history, the repair is not pushed yet.
const repairRoundOf=pr=>(jlLiveNow()||[]).find(e=>e.pr.id===pr.id)?.frame?.round===pr.headRefOid?pr.headRefOid:null;
const explainTitle=pr=>{const r=repairRoundOf(pr);return r?`Why commit ${r.slice(0,7)} failed`:`Why #${pr.number} is failing`;};
/* Explain walks the same stations and lanes as the journey, CI to E2E, and lists each failing check under its lane.
   A station with nothing on this head says so instead of being left out. */
const EXPLAIN_STATIONS=[JS.ci,JS.images,JS.rabbit,JS.review,JS.e2e];
function explainStations(pr,x,peerNote){
 const islands=prIslands(pr),subs={},{tones}=readinessStations(pr,subs),base=esc(x.base.ref),claimed=new Set();
 const rows=EXPLAIN_STATIONS.map(i=>{
  const lanes=(islands[i]||[]).map(l=>({l,checks:x.checks.filter(c=>c.main!=='gate'&&!claimed.has(c)&&l.members?.includes(checkKey(c))&&claimed.add(c))}));
  return {i,lanes,extra:[],word:lanes.length?laneCaption(lanes.map(r=>r.l)):subs[i]||'did not run',tone:lanes.length?laneTone(lanes.map(r=>r.l))||(lanes.every(r=>r.l.state==='skip')?'skip':'run'):tones[i]||'skip'};
 });
 // A review gate's failure sits under PR Advisor's failing lane; any check no lane holds is listed on its station.
 for(const c of x.checks)if(!claimed.has(c)){const r=rows.find(r=>r.i===(c.main==='gate'?JS.review:JS.ci)),lane=r.lanes.find(y=>y.l.state==='fail');(lane?lane.checks:r.extra).push(c);}
 const check=c=>`<li><span>${c.url?`<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.name)}</a>`:esc(c.name)}${c.workflow?`<small>${esc(c.workflow)}</small>`:''}</span><em class="main-${c.main}${c.peerState?` peers-${c.peerState}`:''}">${EXPLAIN_MAIN[c.main]} ${base}${peerNote(c)}</em></li>`;
 const lane=(name,state,word,checks)=>`<li class="explain-lane is-${state}"><div><i aria-hidden="true"></i><span>${esc(name)}</span><em>${esc(word||'')}</em></div>${checks.length?`<ul class="explain-checks">${checks.map(check).join('')}</ul>`:''}</li>`;
 return rows.map(r=>{const [ic,name]=JOURNEY_STATIONS[r.i],body=[...r.lanes.map(({l,checks})=>lane(l.label||l.name,l.state,l.word||laneCaption([l]),checks)),...(r.extra.length?[lane('Other failing checks','fail',`${r.extra.length} failed`,r.extra)]:[])];
  return `<section class="explain-station tone-${r.tone}"><header>${icon(ic)}<b>${esc(name)}</b><em>${esc(r.word)}</em></header>${body.length?`<ul class="explain-lanes">${body.join('')}</ul>`:''}</section>`;}).join('');
}
function explainView(pr,x){
 if(!x)return `<div class="dialog-head"><span class="dialog-icon">${icon('search')}</span><div><h2 id="dialog-title">${esc(explainTitle(pr))}</h2><p>Comparing the failing checks with ${esc(pr.baseRefName||'main')} on GitHub…</p></div></div>`;
 if(x.error)return `<div class="dialog-head"><span class="dialog-icon">${icon('alert')}</span><div><h2 id="dialog-title">${esc(explainTitle(pr))}</h2><p class="error-text">${esc(x.error)}</p></div></div>`;
 const v=x.verdict,base=esc(x.base.ref),a=x.agent;
 const peerNote=c=>c.main==='not-run'&&c.peers&&c.peers.passed+c.peers.failed?` · ${c.peers.failed?`fails on ${c.peers.failed} of ${c.peers.passed+c.peers.failed}`:`passes on all ${c.peers.passed}`} other PRs`:'';
 const last=pr.watch?'Watched: another agent owns this PR, so Warp Speed does not repair it.':!a?'No Repair has judged this PR yet.':a.sameHead?`The last Repair worked on this exact commit ${relative(a.at)} and judged it ${EXPLAIN_AGENT[a.next]||esc(a.next)}. ${esc(a.reason||'')}`:'The last Repair judged an earlier commit, so its verdict does not cover this one.';
 return `<div class="dialog-head"><span class="dialog-icon">${icon('alert')}</span><div><h2 id="dialog-title">${esc(explainTitle(pr))}</h2><p>Head <code>${esc(x.head.slice(0,7))}</code> compared with ${base} at <code>${esc(x.base.sha.slice(0,7))}</code>, committed ${relative(x.base.at)}.</p></div></div>
 ${repairRoundOf(pr)?`<p class="explain-round">${icon('wrench')}A repair is running locally from this commit. Nothing is pushed yet, so these results are from before it.</p>`:''}
 <section class="explain-verdict worth-${v.worth}"><strong>${esc(v.title)}</strong><p>${esc(v.text)}</p></section>
 <h3 class="explain-h">Stations</h3>
 <div class="explain-stations">${explainStations(pr,x,peerNote)}</div>${x.more?`<p class="muted">and ${plural(x.more,'more failing check')}</p>`:''}
 <h3 class="explain-h">Last Repair</h3><p class="explain-last">${last}</p>
 <footer class="dialog-actions">${v.worth==='no'||pr.watch?`<button type="button" class="button primary" data-do="closeModal">Close</button>`:`<button type="button" class="button primary" data-do="retryRepair" data-id="${esc(pr.id)}">${icon('wrench')}Repair</button>`}</footer>`;
}
function journeyApply(animate,{from,history=false}={}){
 tlMount();
 const root=document.getElementById('journey-live');if(!root)return;
 const isLive=root.querySelector('.jl-stage').classList.contains('mode-live');
 let f,prevStation,frames=[],samePr=true,firstShow=false,origin,commits=null,shown=null;
 if(isLive){
  const scoped=liveEntries(state.projects.find(p=>p.id===root.dataset.project)||null,{all:root.classList.contains('compact')}),entry=scoped.find(e=>e.pr.id===jl.livePr);
  if(!entry){document.querySelector('.live-dock')?.remove();return;}
  shown=entry;jlSelfPaint(root,entry.pr);
  // A clicked station replays the journey from there; stations the PR has not reached have nothing to show.
  // The orb glides straight from wherever it is to the clicked station.
  if(from!=null){
   const fr=entry.frame,lane=jlRoot(root);
   origin=lane.flight?.at??lane.replay?.at??lane.orbAt??fr.station;
   // Ahead of the PR's station a replay would not reach the clicked one, so it is shown directly.
   if(from>fr.station&&!lane.replay&&fr.islands?.[from]?.length||from>Math.max(fr.station,fr.loop??fr.station)){jlPeek(root,origin,from,fr.station,{cats:fr.islands?.[from],num:fr.num});return;}
   if(!commits?.length&&from===fr.station&&fr.loop==null&&!lane.replay||reducedMotion()){if(fr.islands?.[from]?.length)jlIsland(root,fr.islands[from],{num:fr.num,station:from});else jlPing(root,from);return;}
  }
  f=entry.frame;firstShow=!jl.liveSeen.has(entry.pr.id);prevStation=jl.liveSeen.get(entry.pr.id)??f.station;samePr=jl.liveSeen.get('shown')===entry.pr.id;
  const moved=prevStation!==f.station||!samePr;
  if(animate===undefined||f.idle)animate=moved&&!f.idle;
  jl.liveSeen.set(entry.pr.id,f.station);jl.liveSeen.set('shown',entry.pr.id);
  root.querySelectorAll('.jl-pick').forEach(el=>{const e=scoped.find(x=>x.pr.id===el.dataset.id);if(e){const s=el.querySelector('span');s.textContent=s.title=chipStatus(e.frame);}});
  const ask=root.querySelector('.jl-ask');
  if(ask){
   // Request review lives only in the action bar; the passed gates on the journey already say why.
   const watched=Boolean(entry.pr?.watch&&entry.pr.state==='OPEN');ask.querySelector('.jl-watching').hidden=!watched;
   // The line only says where things stand; Goal, Repair and Explain live in the action dock below the journey.
   const s=watched||f.step?.kind==='review'?null:f.step,note=ask.querySelector('small');ask.hidden=!s&&!watched;
   if(!s)note.textContent='';
   const halt=agentStopped(entry),haltEl=ask.querySelector('.jl-halt');haltEl.hidden=!halt;
   // The bar says how the last agent ended, so the caption's own last-run line would only repeat it.
   root.querySelector('.jl-caption p')?.toggleAttribute('hidden',Boolean(halt));
   if(halt){ask.hidden=false;haltEl.textContent=`${halt.label} ${relative(new Date(halt.at).toISOString())}`;
    // The station and caption already say what is left; the agent's own reason stays on hover.
    if(!s){note.textContent='';note.title=halt.why||'';}}
   if(s){const busy=['repair','rerun'].includes(s.kind)&&isBusy([entry.pr.repo],[entry.pr.id]);note.textContent=note.title=busy?busyText([entry.pr.repo],[entry.pr.id]):s.title;}
  }
 }else{
  frames=journeyScenes[jl.mode];f=demoFrame(frames[jl.step]);prevStation=(frames[jl.prev]||frames[jl.step])[0];
  if(animate===undefined)animate=false;
 }
 const replay=isLive&&from!=null&&!reducedMotion(),clicked=from!=null;
 // A replay travels the whole way again, so reaching main is a fresh landing even when the PR was already there.
 const node=f.station,back=animate&&samePr&&prevStation>node,landingNew=isLive?prevStation!==JL_LAST||replay:f.layers>((frames[jl.prev]||[])[0]===JL_LAST?frames[jl.prev][6]:0);
 const flight=jlShow(root,f,{prevStation,animate,back,isLive,frames,landingNew,from:from??0,origin,commits,replay,clicked});
 if(shown){setTimeout(()=>{const e=liveEntries(state.projects.find(p=>p.id===root.dataset.project)||null,{all:root.classList.contains('compact')}).find(x=>x.pr.id===shown.pr.id);if(e)liveDockAt(e);},flight||0);}
 root.querySelector('.jl-station.crown small').textContent=isLive?(node===JL_LAST?'landed':''):`${jl.landed} landed`;
 const bar=root.querySelector('.jl-tab.active .jl-tab-bar b');if(bar)bar.style.width=isLive?`${(node+1)/(JL_LAST+1)*100}%`:`${(jl.step+1)/frames.length*100}%`;
 if(!isLive){
  root.querySelectorAll('.jl-dots button').forEach((el,i)=>{el.classList.toggle('on',i===jl.step);el.classList.toggle('seen',i<jl.step);});
  root.querySelector('.jl-count').textContent=`Step ${jl.step+1} of ${frames.length}`;
  const play=root.querySelector('.jl-play');play.innerHTML=`${icon(jl.playing?'stop':'play')}<span>${jl.playing?'Pause':'Play'}</span>`;play.setAttribute('aria-pressed',String(!jl.playing));
  root.querySelector('[data-do="jlBack"]').disabled=jl.step===0;
 }
 return flight;
}
/* Fly the orb and box, then mark stations and fill the ticket. */
function jlShow(root,f,{prevStation,animate,back,isLive,frames=[],landingNew,replay=false,from:start=0,origin,commits=null,clicked=false}){ const lane=jlRoot(root),stage=root.querySelector('.jl-stage'),node=f.station,failed=f.tone==='ruby',landing=node===JL_LAST;
 // Refreshes during a replay of the same PR wait for it to finish, then apply the latest frame.
 if(!replay&&lane.replay?.num===f.num){const rp=lane.replay;rp.pending=f;if(rp.root!==root){rp.root=root;jlLayout(root);jlTicket(root,rp.f);rp.paint();}return 0;}
 lane.replay=null;
 jlLayout(root);
 const from=animate?(isLive?lane.orbAt??prevStation:prevStation):node;
 stage.dataset.tone=f.tone;
 const far=f.loop??node,litTo=Math.max(node,far),lapArc=f.loop!=null?`${JS.change}-${f.loop}`:'';
 clearTimeout(lane.replayTimer);clearTimeout(lane.markTimer);stage.classList.remove('replaying','diff-on');
 root.dataset.litMin=replay?0:jlFrac(litTo);root.dataset.litFrom=replay?0:jlFrac(f.before||0);
 if(animate||replay){clearTimeout(lane.peekTimer);lane.peek=false;}
 const flight=replay||lane.peek?0:jlFly(root,from,node,back);
 if(!flight&&!replay)jlSetLit(root,jlFrac(node));
 // A later station already known to fail or pass (changes requested at Approval while E2E runs) shows its verdict too.
 // Dispatched E2E run on the head on their own, so a set that finished shows its result while the orb waits earlier.
 // E2E and CodeRabbit run on GitHub beside CI, so what they finished on this head shows before the orb gets there.
 const e2eDone=i=>isLive&&i>node&&[JS.e2e,JS.rabbit].includes(i)&&(i===JS.e2e&&e2eFailedEarlier(f.islands?.[i])||(f.islands?.[i]||[]).some(c=>!c.stale&&(i===JS.rabbit?['pass','fail','warn']:['pass','fail']).includes(c.state))&&!(f.islands[i]).some(c=>c.state==='run'));
 const fact=i=>i>=(f.before||0)&&(i<=litTo||isLive&&f.subTones?.[i]&&i===JS.review||e2eDone(i)||isLive&&i>node&&PARALLEL.includes(node)&&PARALLEL.includes(i)&&!busy(i))&&!(i===node&&i===JS.ci)?f.subs?.[i]||'':'';
 // A station's lanes open only when it is clicked; loading or refreshing the page never opens them.
 const visit=(r,i,o={})=>clicked&&f.islands?.[i]?.length?jlIsland(r,f.islands[i],{num:f.num,station:i,...o}):0,visitMs=i=>clicked?islandMsFor(f.islands?.[i]):0;
 if(animate)for(const i of [JS.local,JS.ci,JS.images])jlCounted.delete(`${root.dataset.key||'guide'}:${f.num||''}:${i}`);
 const ev=root.querySelector('.jl-event'),evText=isLive?f.draftEvent||'':'';
 if(ev){ev.hidden=!evText;ev.className=`jl-event ${/^still/.test(evText)?'draft':'pass'}`;ev.querySelector('b').textContent=evText;ev.title=/^still/.test(evText)?'Still a draft. Repair takes it out of draft once everything a draft runs is green.':`Draft exit: ${evText}.`;}
 const caption=(el,t,i)=>{const sub=el.querySelector('.jl-label small');if(!sub||i===lane.island?.station&&islandOpen(lane.island))return;el.classList.toggle('where',Boolean(t));el.classList.toggle('pushed',/^pushed/.test(t||''));
  if(!jlCountUp(sub,`${root.dataset.key||'guide'}:${f.num||''}:${i}`,t,f.subTones?.[i])){sub.textContent=t||sub.dataset.sub;if(t&&f.subTones?.[i])sub.classList.add(`jl-${f.subTones[i]}`);}};
 // A push starts CI, Images and CodeRabbit together, so each one still running glows, not only the one the orb is on.
 // Another agent's unpushed repair runs alongside them too, so Repair glows while the orb stays on the pushed head.
 const busy=i=>i===JS.change?Boolean(f.localWork)&&!(f.round&&node!==JS.change):PARALLEL.includes(i)&&(f.islands?.[i]||[]).some(c=>c.state==='run');
 // Around one still running behind the orb the line shows it running, so it does not read as passed.
 const gaps=r=>{r.querySelectorAll('.jl-lit-gap').forEach(g=>{const i=Number(g.dataset.i);g.setAttribute('width',i<node&&busy(i)?(jlFrac(i+.5)-jlFrac(i-.5))*1000:0);});
  r.querySelectorAll('.jl-wave-run').forEach(g=>{g.hidden=!(Number(g.dataset.i)<node&&busy(Number(g.dataset.i)));});};
 // While any of the three is running, the ticket rides the group box and reports each one, and all three glow alike.
 const par=isLive&&PARALLEL.includes(node)&&PARALLEL.some(busy);
 // The ticket leaves the group box whenever the orb moves; mark puts it back once the orb lands on one of the three.
 // A rebuild of the markup starts in the group box when the ticket was already in it, so the ticket does not glide
 // from CI to the box again on every refresh.
 const unpar=(r=root)=>{lane.par=null;r.querySelector('.jl-stage')?.classList.remove('in-par');const rows=r.querySelector('.jl-parrows');if(rows)rows.innerHTML='';};
 const mark=(r=root)=>{gaps(r);r.querySelector('.jl-stage')?.classList.toggle('in-par',par);
  const rows=r.querySelector('.jl-parrows');if(rows)rows.innerHTML=par?parShown().map(i=>{const [t,tone,parts=[[t,tone]]]=parLine(f.islands?.[i],i===JS.rabbit&&Boolean(f.draft));return `<b>${JOURNEY_STATIONS[i][1]}</b><span class="is-${tone}">${parts.map(([w,k])=>`<i class="is-${k}">${esc(w)}</i>`).join(' · ')}</span>`;}).join(''):'';const runs=par?parShown().filter(busy):[],px=runs.length?runs.reduce((t,i)=>t+jlFrac(i)*100,0)/runs.length:jlFrac(JS.images)*100;lane.par=par?{num:f.num,rows:rows?.innerHTML||'',busy:runs,x:px}:null;r.querySelector('.jl-stage')?.style.setProperty('--par-x',px);jlParFork(r);
  r.querySelectorAll('.jl-station').forEach((el,i)=>{
  const before=i<(f.before||0);el.classList.toggle('before',before);
  // Images and CodeRabbit start with CI on the same push, so once they finish they show their result ahead of the orb.
  const groupTone=isLive&&!before&&i>node&&PARALLEL.includes(node)&&PARALLEL.includes(i)&&!busy(i)&&f.islands?.[i]?.length?laneTone(f.islands[i]):null;
  const ahead=isLive&&!before&&i>node&&(i===JS.review||e2eDone(i))?f.subTones?.[i]||(i===JS.rabbit?laneTone(f.islands[i]):null):groupTone==='pass'||groupTone==='fail'?groupTone:null;
  el.classList.toggle('done',!before&&i!==node&&(i<=litTo&&(i<node||f.loop!=null)||ahead==='pass')&&!busy(i));el.classList.toggle('active',i===node&&!(par&&busy(i)));
  el.classList.toggle('ahead-fail',ahead==='fail');el.classList.toggle('tone-amethyst',isLive&&i===node&&lanesRunning(f.islands?.[i]));
  const side=(i!==node||par)&&busy(i),with_=[JS.change,...PARALLEL].filter(k=>k!==i&&busy(k)).map(k=>JOURNEY_STATIONS[k][1]);el.classList.toggle('parallel',side);
  caption(el,i===JS.change&&f.localWork&&i!==node&&!f.round?'repairing':fact(i),i);
  el.title=[f.stationTitles?.[i]||'',busy(i)&&with_.length?`Running at the same time as ${nameList(with_)}.${i===JS.change?'':' Click to see its lanes.'}`:''].filter(Boolean).join('\n');
  const broken=i===node&&failed;
  if(el.classList.contains('failed')!==broken){el.classList.toggle('failed',broken);el.querySelector('.jl-gem').innerHTML=icon(broken?'alert':JOURNEY_STATIONS[i][0]);}
 });};
 const arcs=(done,r=root)=>r.querySelectorAll('[data-arc]').forEach(el=>{
  const [a,b]=el.dataset.arc.split('-').map(Number),hit=(q,r)=>Math.min(q,r)===a&&Math.max(q,r)===b;
  el.classList.toggle('live',!replay&&back&&hit(prevStation,node));
  el.classList.toggle('used',isLive?done&&el.dataset.arc===lapArc:jl.step>0&&frames.slice(1,jl.step+1).some((q,i)=>q[0]<frames[i][0]&&hit(q[0],frames[i][0])));
 });
 let total=flight;
 /* First view of a live PR: replay its first pass, the repair lap back to Repair when there was one, then where it is now. */
 if(replay){
  // The journey can be rebuilt mid-replay (fresh data re-renders the page); every step works on rp.root, the current copy.
  cancelAnimationFrame(lane.raf);lane.flight=null;lane.diffs.delete(`${f.num}:replay`);jlIslandClose(root);unpar();
  const rp=lane.replay={num:f.num,f,root,pending:null,done:new Set(Array.from({length:Math.floor(Math.min(origin??0,start))+1},(_,i)=>i)),caps:new Map(),statusText:'',at:origin??start,lit:0,tone:'amethyst'};
  // The first pass is background, so it moves quicker; the repair lap and where the PR is now get the time.
  const R=()=>rp.root,stations=()=>[...R().querySelectorAll('.jl-station')],DWELL=1700,QUICK=.8,QUICK_DWELL=1300;
  const tone=t=>{rp.tone=t;R().querySelector('.jl-stage').dataset.tone=t;R().querySelector('.jl-ticket-gem').className=`jl-ticket-gem tone-${t}`;};
  const say=t=>{rp.statusText=t;R().querySelector('.jl-status').textContent=t;};
  rp.paint=()=>{R().querySelector('.jl-stage').classList.add('replaying');unpar(R());stations().forEach((el,i)=>{el.classList.toggle('done',rp.done.has(i));el.classList.remove('active');caption(el,rp.caps.get(i)||'',i);});R().dataset.litMin=rp.lit;if(rp.arc)R().querySelectorAll(`[data-arc="${rp.arc}"]`).forEach(el=>el.classList.add('live'));if(!jlAdopt(R()))jlFly(R(),rp.at,rp.at,false);say(rp.statusText);tone(rp.tone);R().querySelector('.jl-stage').classList.toggle('diff-on',Boolean(rp.diffOn));if(rp.diff)jlDiff(R(),rp.diff,`${f.num}:replay`);if(rp.sha!=null)R().querySelectorAll('.jl-commit .jl-sha').forEach((el,k)=>el.classList.toggle('playing',k===rp.sha));};
  // Words for local checks and E2E come from what was read for them; with no record the replay says so.
  const said=(i,pass,fail,run,none)=>{const t=f.subTones?.[i],c=f.subs?.[i]||'';return !c||/^no (local )?record|^no Warp Speed evidence|none dispatched/.test(c)?none:t==='fail'?fail:t==='pass'?pass:run;};
  const LOCAL=said(JS.local,'changed and checked locally','local checks failed','local checks running','changed locally'),E2E=said(JS.e2e,'through E2E','E2E failed','E2E running','no E2E found');
  const IMAGES=said(JS.images,'images built','images failed','images building','no image checks');
  const FIRST={[JS.issue]:'issue researched',[JS.change]:LOCAL,[JS.commit]:'committed',[JS.push]:'PR opened',[JS.ci]:'through CI',[JS.images]:IMAGES,[JS.rabbit]:'reviewed',[JS.review]:'reviewed',[JS.e2e]:E2E,[JS.queue]:'with reviewers',[JS.main]:'landed'};
  const TROUBLE={[JS.push]:'merge conflict',[JS.ci]:'CI failed',[JS.images]:'images failed',[JS.rabbit]:'CodeRabbit findings',[JS.review]:'review findings',[JS.e2e]:'E2E failed',[JS.queue]:'changes requested'};
  const LAP={[JS.change]:'repaired',[JS.commit]:'committed',[JS.push]:'pushed',[JS.ci]:'through CI',[JS.images]:IMAGES,[JS.rabbit]:'back in review',[JS.review]:'back in review',[JS.e2e]:E2E,[JS.queue]:'back to reviewers'};
  const showDiff=d=>{rp.diff=d;jlDiff(R(),d,`${f.num}:replay`);};
  const arrive=(i,lap)=>{rp.at=i;rp.done.add(i);if(lap||f.loop==null)rp.caps.set(i,fact(i));const el=stations()[i];if(el){el.classList.add('done');caption(el,rp.caps.get(i)||'',i);}const broke=!lap&&i===f.loop&&TROUBLE[i];tone(broke?'ruby':'amethyst');const sz=f.loop!=null&&f.sizes,d=lap?(i===JS.change?sz?.repair||rp.diff:i>=JS.push?f.diff:rp.diff):i>=JS.push?(sz&&i<=f.loop?sz.before:f.diff):null;
   if(d){showDiff(d);if(!rp.diffOn){rp.diffOn=true;R().querySelector('.jl-stage').classList.add('diff-on');}}say(lap?LAP[i]||FIRST[i]:broke||FIRST[i]);};
  const finish=()=>{const r=R();r.querySelectorAll('.jl-sha.playing').forEach(el=>el.classList.remove('playing'));tone(f.tone);jlDiff(r,f.diff,f.num);r.querySelector('.jl-stage').classList.remove('replaying','diff-on');r.querySelector('.jl-status').textContent=f.ticketStatus||chipStatus(f);r.dataset.litMin=jlFrac(litTo);mark(r);arcs(true,r);restartAnimation(r.querySelector('.jl-caption'),'swap');lane.replay=null;if(rp.pending)jlShow(r,rp.pending,{prevStation:node,animate:rp.pending.station!==node,back:rp.pending.station<node,isLive});};
  const legs=[],onLap=f.loop!=null&&start>0&&start<=node&&!commits?.length;
  if(commits?.length){
   // Each earlier head goes as far as CI with its real result, then loops back to Repair for the next push; the head gets the full journey.
   const head=commits.head;
   commits.forEach((c,j)=>{for(let i=j?JS.change+1:1;i<=c.stop;i++)legs.push([i-1,i,false,false,{c,j:c.k}]);const n=commits[j+1]||head;legs.push([c.stop,JS.change,true,false,{c,j:c.k,next:{oid:n.oid,j:n.k}}]);});
   for(let i=JS.change+1;i<=node;i++)legs.push([i-1,i,false,true,{c:head,j:head.k}]);
  }else if(onLap){
   // A station the current head has reached plays forward from there on that head, without the earlier lap back to Repair.
   for(let i=start+1;i<=node;i++)legs.push([i-1,i,false,true]);
  }else{
   for(let i=1;i<=far;i++)legs.push([i-1,i,false,false]);
   if(f.loop!=null){legs.push([far,JS.change,true,true]);for(let i=JS.change+1;i<=node;i++)legs.push([i-1,i,false,true]);}
   legs.splice(0,start);
  }
  // A station this head passes by (Exit draft after the PR already left draft) is flown over on the head's own journey.
  for(const i of f.skips||[])for(let k=legs.length-1;k>0;k--){const [a,b,orbit,lap]=legs[k-1],next=legs[k];
   if(b===i&&next[0]===i&&!orbit&&!next[2]&&(lap||f.loop==null&&!commits?.length))legs.splice(k-1,2,[a,next[1],false,next[3],next[4]]);}
  // A station the project does not have is not drawn, so the ticket flies straight past it.
  for(let k=legs.length-1;k>0;k--){const [a,b,orbit,,x]=legs[k-1],next=legs[k];
   if(jlHidden.has(b)&&next[0]===b&&!orbit&&!next[2])legs.splice(k-1,2,[a,next[1],false,next[3],next[4]??x]);}
  const shaOn=j=>{rp.sha=j;R().querySelectorAll('.jl-commit .jl-sha').forEach((el,k)=>el.classList.toggle('playing',k===j));};
  const old=(b,{c,j,next})=>{
   rp.at=b;rp.done.add(b);const el=stations()[b],sha=c.oid.slice(0,7),[t,word]=COMMIT_CI[c.ci]||['','CI not reported'];
   if(next){
    for(let i=JS.change+1;i<=JL_LAST;i++){rp.done.delete(i);rp.caps.delete(i);const s=stations()[i];if(s){s.classList.remove('done');caption(s,'',i);}}
    rp.lit=0;R().dataset.litMin=0;jlSetLit(R(),jlFrac(JS.change));
    rp.caps.set(JS.change,`pushed ${next.oid.slice(0,7)}`);tone('amethyst');shaOn(next.j);say(`new push ${next.oid.slice(0,7)}`);
   }else if(b===JS.ci){
    const w=c.ci?word.replace(/^CI /,''):'no CI result',last=b===c.stop;
    rp.caps.set(b,`${sha} · ${w}`);tone(t==='fail'?'ruby':!last&&t==='pass'?'emerald':last?'topaz':'amethyst');
    say(last&&t!=='fail'?`${sha}: ${c.ci?word:'no CI result'}, replaced`:`${sha}: ${word}`);
   }else if(b===JS.review&&c.review){
    const login=(c.review.author?.login||'').replace(/\[bot\]$/,''),who=login==='coderabbitai'?'CodeRabbit':login||'a reviewer',ask=c.review.state==='CHANGES_REQUESTED'?'requested changes':c.review.state==='APPROVED'?'approved':'commented';
    rp.caps.set(b,`${who} ${ask}`);tone(ask==='approved'?'emerald':ask==='requested changes'?'ruby':'topaz');say(`${sha}: ${who} ${ask}`);
   }
   else{rp.caps.set(b,'');tone('amethyst');say(`${sha}: ${FIRST[b]}`);}
   if(el){el.classList.add('done');caption(el,rp.caps.get(b)||'',b);}
  };
  let k=0;
  const next=()=>{
   if(lane.replay!==rp)return;
   const [a,b,orbit,lap]=legs[k++],last=k===legs.length,arc=orbit?[...R().querySelectorAll(`[data-arc="${b}-${a}"]`)]:[];
   if(orbit){rp.lit=jlFrac(legs[k-1][4]?.c?.stop??far);R().dataset.litMin=rp.lit;}
   rp.arc=orbit?`${b}-${a}`:'';arc.forEach(el=>el.classList.add('live'));
   const meta=legs[k-1][4],hist=meta&&!lap,quick=hist||!lap&&!orbit&&f.loop!=null,d=jlFly(R(),a,b,orbit,quick?QUICK:.8);
   if(meta&&lap&&rp.sha!==meta.j)shaOn(meta.j);
   lane.markTimer=setTimeout(()=>{if(lane.replay!==rp)return;rp.arc='';R().querySelectorAll('[data-arc]').forEach(el=>el.classList.remove('live'));if(last){finish();visit(R(),b);return;}if(hist){old(b,meta);lane.replayTimer=setTimeout(next,b===JS.ci||meta.next?DWELL:QUICK_DWELL);return;}arrive(b,lap);const island=lap||f.loop==null?visit(R(),b):0;lane.replayTimer=setTimeout(next,(quick?QUICK_DWELL:DWELL)+island);},d);
  };
  rp.paint();stations().forEach(el=>caption(el,''));arcs(false);
  const swift=origin!=null&&Math.abs(origin-start)>.01?jlFly(R(),origin,start,false,.45):0;
  const begin=()=>{
   if(lane.replay!==rp)return;
   rp.begun=true;
   if(commits?.length){shaOn(commits[0].k);say(`${commits[0].oid.slice(0,7)}: ${FIRST[0]}`);}
   else for(let i=1;i<=start;i++)arrive(i,onLap);
   if(!legs.length){finish();visit(R(),start);return;}
   const lead=start&&(f.loop==null||onLap)&&!commits?.length?visit(R(),start):0;
   lane.replayTimer=setTimeout(next,(swift?DWELL/3:DWELL/2)+lead);
  };
  setTimeout(()=>{if(lane.replay===rp)say(rp.statusText||FIRST[swift?start:0]);});
  if(swift)lane.replayTimer=setTimeout(begin,swift);else begin();
  total=swift+DWELL/2+(start&&(f.loop==null||onLap)?visitMs(start):0)+legs.reduce((t,[a,b,orbit,lap])=>{const quick=!lap&&!orbit&&f.loop!=null;return t+(orbit?1350*.8:(560+Math.abs(b-a)*300)*(quick?QUICK:.8))+(quick?QUICK_DWELL:DWELL)+(lap||f.loop==null?visitMs(b):0);},0);
 }
 else{
  const keep=jlIslandBusy(root,f.num);
  if(keep)jlIslandPaint(root);else jlIslandClose(root);
  const arrive=!keep&&animate&&f.islands?.[node]?.length,speed=isLive?1:.8;
   if(flight){root.querySelectorAll('.jl-station.active').forEach(el=>el.classList.remove('active'));unpar();lane.markTimer=setTimeout(()=>{mark();if(arrive)visit(root,node,{speed});},flight*.92);}
  else{mark();if(arrive)visit(root,node,{speed});}
  if(arrive)lane.islandEnd=Date.now()+flight+islandMsFor(f.islands[node],speed);
 }
 if(!replay)arcs(true);
 const cap=jlTicket(root,f);
 if(replay&&lane.replay){const t=lane.replay.tone;stage.dataset.tone=t;root.querySelector('.jl-ticket-gem').className=`jl-ticket-gem tone-${t}`;}
 if(animate){
  restartAnimation(root.querySelector('.jl-ticket'),back?'hop-back':'hop');
  restartAnimation(cap,'swap');
  if(landing&&landingNew)burstOnLanding(root,lane,flight);
 }
 return total;
}
function jlTicket(root,f){
 root.querySelector('.jl-stage').dataset.tone=f.tone;
 const num=root.querySelector('.jl-num');num.textContent=f.num;
 let ep=root.querySelector('.jl-epic');
 if(f.epic){if(!ep){ep=document.createElement('small');ep.className='jl-epic';num.after(ep);}ep.textContent=`Epic #${f.epic.number}`;ep.title=`Part of epic #${f.epic.number}: ${f.epic.title}`;}else ep?.remove();
 root.querySelector('.jl-status').textContent=f.ticketStatus||chipStatus(f);
 root.querySelector('.jl-title').textContent=f.title;
 root.querySelector('.jl-findings').innerHTML=f.marks.map(k=>`<i class="${k}"></i>`).join('');
 root.querySelector('.jl-commits').textContent=f.note;
 root.querySelectorAll('.jl-layers i').forEach((el,i)=>{el.className=f.failed&&i===2?'bad':i<f.layers?'good':'';});
 root.querySelector('.jl-ticket-gem').className=`jl-ticket-gem tone-${f.tone}`;
 jlDiff(root,f.diff,f.num);
 const cap=root.querySelector('.jl-caption');for(const [el,text,html] of [[cap.querySelector('h3'),f.caption,f.captionHtml],[cap.querySelector('p'),f.detail]]){if(html)el.innerHTML=html;else el.textContent=text;el.title=text;}
 return cap;
}
/* GitHub-style diffstat: +N and -M counters plus five gem blocks split between additions and deletions. */
function jlDiffBlocks(d){
 if(!d)return ['','','','',''];
 const total=d.additions+d.deletions,filled=Math.min(5,total),add=total?Math.round(filled*d.additions/total):0;
 return Array.from({length:5},(_,i)=>i<add?'add':i<filled?'del':'');
}
const jlCount=n=>n>=10000?`${(n/1000).toFixed(n>=100000?0:1).replace(/\.0$/,'')}k`:String(n);
function jlDiff(root,d,key){
 const el=root.querySelector('.jl-diff');if(!el)return;
 const diffs=jlRoot(root).diffs,prev=diffs.get(key);diffs.set(key,d);
 el.hidden=!d;root.querySelector('.jl-ticket')?.classList.toggle('has-diff',Boolean(d));
 if(!d)return;
 const motion=!reducedMotion();
 const [addEl,delEl]=el.querySelectorAll('b'),label=el.querySelector('small');
 // A newer count stops the roll still running, so a skipped-past station's number never lands after the current one.
 const count=(node,sign,from,to)=>{
  const run=node.jlRoll=(node.jlRoll||0)+1;
  if(!motion||from===to){node.textContent=sign+jlCount(to);return;}
  node.textContent=sign+jlCount(from);
  node.classList.remove('bump');void node.offsetWidth;node.classList.add('bump');
  const t0=performance.now(),tick=now=>{if(!node.isConnected||node.jlRoll!==run)return;const k=Math.min(1,(now-t0)/700);node.textContent=sign+jlCount(Math.round(from+(to-from)*(1-(1-k)**3)));if(k<1)requestAnimationFrame(tick);};
  requestAnimationFrame(tick);
 };
 // Counters roll only while the same quantity changes; switching between the PR total and one repair swaps them.
 const swap=prev&&prev.label!==d.label;
 count(addEl,'+',swap?d.additions:prev?.additions??0,d.additions);
 count(delEl,'\u2212',swap?d.deletions:prev?.deletions??0,d.deletions);
 if(swap&&motion)restartAnimation(el,'swap');
 const before=jlDiffBlocks(prev),after=jlDiffBlocks(d);
 el.querySelectorAll('.jl-diffbar i').forEach((b,i)=>{b.className=after[i];if(motion&&after[i]&&after[i]!==before[i]){b.style.animationDelay=`${i*60}ms`;b.classList.add('pop');}});
 label.textContent=d.label;
}
function journeyRerender(){
 const root=document.getElementById('journey-live');if(!root)return;
 const compact=root.classList.contains('compact'),project=state.projects.find(p=>p.id===root.dataset.project)||null;
 const html=journeyLive({compact,project});
 if(!html){root.remove();return;}
 root.outerHTML=html;journeyApply();
}
function jlLiveNow(){
 const root=document.getElementById('journey-live');if(!root)return null;
 const compact=root.classList.contains('compact');if(!compact&&jl.mode!=='live')return null;
 return compact?liveEntries(state.projects.find(p=>p.id===root.dataset.project)||null,{all:true}):liveEntries();
}
function restartAnimation(el,cls){if(!el)return;el.classList.remove('hop','hop-back','swap');void el.offsetWidth;el.classList.add(cls);}
// Fires once the orb has settled on main after any replay or flight; a newer journey on this lane cancels it.
function burstOnLanding(root,lane,flight){
 const token=lane.burstToken=(lane.burstToken||0)+1,until=Date.now()+(flight||0)+60000;
 lane.burstWait=true;
 const check=()=>{
  const cur=root.isConnected?root:document.getElementById(root.id);
  if(lane.burstToken!==token)return;
  if(!cur||Date.now()>until){lane.burstWait=false;return;}
  if(!lane.replay&&!lane.flight&&(lane.orbAt??JL_LAST)===JL_LAST){lane.burstWait=false;return journeyBurst(cur.querySelector('.jl-burst'));}
  setTimeout(check,150);
 };
 setTimeout(check,Math.max(0,(flight||0)*.9));
}
function journeyBurst(el){
 if(!el||reducedMotion())return;
 landingBurst(el.closest('.jl-station')?.querySelector('.jl-gem')||el,pageStyle(),{rider:el.closest('.jl-journey')?.querySelector('.jl-orb')});
}
function journeyGo(step){
 const frames=journeyScenes[jl.mode];
 step=Math.max(0,Math.min(frames.length-1,step));
 if(step>jl.step){for(let s=jl.step+1;s<=step;s++){const f=frames[s],p=frames[s-1];if(f[0]===JL_LAST)jl.landed+=f[6]-(p[0]===JL_LAST?p[6]:0);}}
 jl.prev=jl.step;jl.step=step;journeyApply(true);journeySchedule();
}
function journeyMode(mode,{advanceCycle=false,user=false}={}){
 if(user)jl.userMode=true;
 jl.mode=mode;jl.step=0;jl.prev=0;if(advanceCycle)jl.cycle++;
 const root=document.getElementById('journey-live');if(!root||root.classList.contains('compact'))return;
 root.outerHTML=journeyLive();
 document.querySelector('#journey-live .jl-stage')?.classList.add('enter');
 journeyApply(mode==='live'?true:false);journeySchedule();
}
function journeySchedule(){
 clearTimeout(jl.timer);jl.timer=0;
 if(!jl.playing||jl.mode==='live'||document.getElementById('journey-live')?.classList.contains('compact'))return;
 const last=jl.step===journeyScenes[jl.mode].length-1;
 const island=Math.max(0,(jlRoots.get('guide')?.islandEnd||0)-Date.now()+300);
 jl.timer=setTimeout(journeyTick,Math.max(last?JOURNEY_HOLD:JOURNEY_BEAT,island));
}
function journeyTick(){
 jl.timer=0;
 const root=document.getElementById('journey-live');if(!root||!jl.playing||jl.mode==='live')return;
 const r=root.getBoundingClientRect();
 if(document.hidden||r.bottom<0||r.top>innerHeight){journeySchedule();return;}
 const keys=Object.keys(JOURNEY_MODES);
 if(jl.step===journeyScenes[jl.mode].length-1)journeyMode(keys[(keys.indexOf(jl.mode)+1)%keys.length],{advanceCycle:jl.mode===keys[keys.length-1]});
 else journeyGo(jl.step+1);
}
function journeyMount(){
 if(['guide','workspace'].includes(ui.page))loadLiveActivity();
 if(!document.getElementById('journey-live')){clearTimeout(jl.timer);jl.timer=0;return;}
 if(jl.playing===null)jl.playing=!reducedMotion();
 journeyApply();if(!jl.timer)journeySchedule();
 const root=document.getElementById('journey-live');if(jlRoot(root).island)jlIslandPaint(root);
}

/* Resolve CSS colors through WebKit so the Mac view uses the same colors even
   when a style expresses them in HSL or color-mix(). */
const desktopPalettes=new Map();
function desktopPalette(theme,style) {
 const key=theme+'/'+style;
 if(desktopPalettes.has(key))return desktopPalettes.get(key);
 const css=getComputedStyle(document.documentElement);
 const canvas=Object.assign(document.createElement('canvas'),{width:1,height:1});
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const palette={};
 if(ctx){
  for(const name of ['bg','bg-glow','surface','line','ink','muted','accent','amethyst','emerald','topaz','ruby','sapphire']){
   ctx.clearRect(0,0,1,1);
   ctx.fillStyle='transparent';
   ctx.fillStyle=css.getPropertyValue('--'+name).trim();
   ctx.fillRect(0,0,1,1);
   const rgba=[...ctx.getImageData(0,0,1,1).data];
   if(rgba[3])palette[name]='#'+rgba.slice(0,rgba[3]===255?3:4).map(n=>n.toString(16).padStart(2,'0')).join('');
  }
 }
 desktopPalettes.set(key,palette);
 return palette;
}

/* Read the same resolved Journey entries as Workspace without copying HTML,
   agent logs or browser-only objects into the native view. */
function desktopJourney(projectId, selectedID) {
 const theme=document.documentElement.dataset.theme||'light',style=pageStyle();
 const projects=state.projects.map(({id,name,repo})=>({id,name:name||repo})),p=projectId==null?project():state.projects.find(x=>x.id===projectId);
 if(loaded)void loadLiveActivity();
 const entries=loaded?liveEntries(p,{all:true}).filter(e=>JOURNEY_STATIONS[e.frame.station]):[];
 const entry=entries.find(e=>e.pr.id===selectedID)||entries.find(e=>e.pr.id===jl.livePr)||entries[0];
 const f=entry?.frame,unused=stationsUnused(p||(entry&&!entry.issue?projectOf(entry.pr):null));
 unused.add(JS.ready); // As on the web track, leaving draft is an event.
 const stations=JOURNEY_STATIONS.flatMap(([icon,label],id)=>{
  if(unused.has(id)&&id!==f?.station)return [];
  const tone=f?.subTones?.[id]||'';
  const lanes=(f?.islands?.[id]||[]).map(c=>({label:c.label||c.name||c.id||'Check',state:c.state||'',detail:c.word||'',stale:Boolean(c.stale)}));
  return [{id,icon,label,tone,status:f?.subs?.[id]||'',detail:f?.stationTitles?.[id]||'',lanes}];
 });
 const rows=entries.map(({pr,frame,issue,landing,closed,running})=>({
  id:pr.id,number:String(pr.number),title:pr.title||'',repo:pr.repo||'',station:frame.station,stationLabel:JOURNEY_STATIONS[frame.station][1],
  status:isReadyNow(pr)&&!frame.roundBox?'Passed':chipStatus(frame),tone:frame.tone||'muted',
  kind:issue?'issue':landing?'merged':closed?'closed':'open',running:Boolean(running),watching:Boolean(pr.watch),
 }));
 return {version:1,loaded,connected:stream.readyState===EventSource.OPEN,theme,style,palette:desktopPalette(theme,style),projects,projectID:p?.id||'',
  rows,stations,selected:entry?.pr.id||'',caption:f?.caption||'',next:f?.step?.title||'',
  connectionSlow:Boolean(liveLocal.github?.backoff),observedAt:liveLocal.observedAt||''};
}
if(window.webkit?.messageHandlers?.warpSpeed){
 window.warpSpeedDesktop={
  journey:desktopJourney,
  navigate(page){if(PAGES.includes(page))go(page);},
  setTheme(mode){if(['light','dark','auto'].includes(mode))setTheme(mode);},
  setStyle(style){if(window.warpspeedStyle.styles.includes(style))setStyle(style);},
  openJourney(projectId,id,station){
   const p=state.projects.find(x=>x.id===projectId),entry=liveEntries(p,{all:true}).find(e=>e.pr.id===id);
   const owner=p||(entry&&(entry.issue?projectByRepo(entry.pr.repo):projectOf(entry.pr)));
   setProject(owner?.id||'all');ui.focus=null;jl.livePr=entry?.pr.id||'';ui.tab='live';receiptUI?.leave();go('workspace');
   if(entry&&Number.isInteger(station))document.querySelector(`#journey-live [data-do="jlStationGo"][data-station="${station}"]:not([hidden])`)?.click();
  },
 };
}

/* ───────────────────────── Settings ───────────────────────── */

async function loadConnections(){try{connections=await api('/api/connections');render();}catch{}}
const AGENT_NAMES={codex:'Codex',cursor:'Cursor'};
const selectedAgent=()=>state.settings?.agent==='cursor'?'cursor':'codex';
function cursorModels(){
 const model=state.settings?.model||'',list=[...(connections.cursor?.models||[])];
 if(model&&!list.some(m=>m.id===model))list.unshift({id:model,label:model});
 return list;
}
const modelLabel=id=>{if(!id)return '';const m=cursorModels().find(x=>x.id===id);if(!m)return id;const r=modelRow(m);return r.effort?`${r.name} ${r.effort}`:r.name;};
function agentSummary(){
 const model=state.settings?.model||'';
 return selectedAgent()==='cursor'?`Cursor · ${model&&model!=='auto'?modelLabel(model):'Cursor default model'}`:`Codex · ${codexSelectedModel('default')} · ${state.settings?.codexEffort||'xhigh'} for repairs`;
}
function runAgentLabel(run){return run.agent?[AGENT_NAMES[run.agent]||run.agent,run.agentModel||(run.model&&modelLabel(run.model))].filter(Boolean).join(' · '):'';}
function modelPick(){
 const sel=state.settings?.model&&state.settings.model!=='auto'?state.settings.model:'',q=ui.modelQuery||'',open=pickOpen==='agent-model';
 const {featured,rest}=modelRows(cursorModels()),top=new Set(featured.map(r=>r.id));
 const cur=[...featured,...rest].find(r=>r.id===sel);
 const text=r=>`<span>${esc(r.name)}</span>${r.effort?` <span class="pick-effort">${esc(r.effort)}</span>`:''}`;
 const row=r=>`<button type="button" role="option" class="pick-option" data-pick-value="${esc(r.id)}" data-search="${esc(r.search)}"${top.has(r.id)?' data-featured':''} aria-selected="${r.id===sel}"${modelShown(r,{query:q,featured:top.has(r.id),selected:r.id===sel})?'':' hidden'}><span class="pick-name">${text(r)}</span>${icon('check','pick-check')}</button>`;
 const auto={search:'auto cursor default'};
 return `<div class="select-pill tpick wide model-pick${open?' is-open':''}" data-tpick="agent-model"><input type="hidden" id="agent-model" data-change="agentModel" value="${esc(sel)}">
  <button type="button" class="pick-button" id="agent-model-button" data-tpick-toggle aria-haspopup="listbox" aria-expanded="${open}" aria-label="Cursor model: ${esc(cur?`${cur.name} ${cur.effort}`:sel||'Auto')}"><span class="pick-label">${cur?text(cur):sel?esc(sel):'<span>Auto</span> <span class="pick-effort">Cursor default</span>'}</span>${icon('down','select-caret')}</button>
  <div class="pick-menu" role="listbox" aria-label="Cursor model"${open?'':' hidden'}>
   <label class="pick-search">${icon('search')}<input id="model-search" type="search" placeholder="Search models" value="${esc(q)}" autocomplete="off" aria-label="Search models"></label>
   <button type="button" role="option" class="pick-option" data-pick-value="" data-search="${auto.search}" data-featured aria-selected="${!sel}"${modelShown(auto,{query:q,featured:true})?'':' hidden'}><span class="pick-name"><span>Auto</span> <span class="pick-effort">Cursor default</span></span>${icon('check','pick-check')}</button>
   <hr class="pick-sep">
   ${featured.map(row).join('')}${rest.map(row).join('')}
   <p class="pick-empty"${q&&![...featured,...rest].some(r=>modelShown(r,{query:q}))&&!modelShown(auto,{query:q})?'':' hidden'}>No models match.</p>
  </div></div>`;
}
function modelSearch(menu,q){
 let any=false;
 for(const o of menu.querySelectorAll('.pick-option')){const show=modelShown({search:o.dataset.search||''},{query:q,featured:o.hasAttribute('data-featured'),selected:o.getAttribute('aria-selected')==='true'});o.hidden=!show;if(show)any=true;}
 menu.querySelector('.pick-empty').hidden=any||!q.trim();
 menu.querySelector('.pick-sep').hidden=Boolean(q.trim());
}
document.addEventListener('input',e=>{if(e.target.id!=='model-search')return;ui.modelQuery=e.target.value;modelSearch(e.target.closest('.pick-menu'),ui.modelQuery);});
function agentSetupSteps(id,c){
 if(!c||c.connected)return '';
 const copyRow=cmd=>`<div class="command-row"><code>${esc(cmd)}</code><button class="icon-button small" data-do="copy" data-text="${esc(cmd)}" aria-label="Copy command">${icon('copy')}</button></div>`;
 if(id==='codex')return `<ol class="steps-list"><li>Open the Codex app and sign in with your ChatGPT account.</li>${c.loginCommand?`<li>Still disconnected? Run this in Terminal and finish the browser sign-in:${copyRow(c.loginCommand)}</li>`:'<li>Install or reopen the Codex app so Warp Speed can find it.</li>'}<li>Choose <strong>Check again</strong>.</li></ol>`;
 const cmd=c.state==='missing'?c.installCommand:c.loginCommand,row=cmd?copyRow(cmd):'';
 return `<ol class="steps-list">${c.state==='missing'?`<li>Install the Cursor CLI in Terminal:${row}</li><li>Sign in with <code>cursor-agent login</code>.</li>`:`<li>Sign in to Cursor in Terminal and finish the browser sign-in:${row}</li>`}<li>Choose <strong>Check again</strong>.</li></ol>`;
}
async function saveAgent(data){try{state.settings=await api('/api/settings',data);factoryCache.delete('/api/factory');render();toast(data.agent?`Warp Speed now runs with ${AGENT_NAMES[data.agent]}.`:data.codexEffort?`Codex repairs now reason at ${data.codexEffort}.`:data.codexModels?'Codex stage models updated. New runs use these choices.':`Cursor now uses ${data.model&&data.model!=='auto'?modelLabel(data.model):'its default model'}.`);}catch(e){toast(e.message,'error');}}
const testKeys=()=>state.settings?.testKeys||(/Mac/i.test(navigator.platform)?'keychain':'environment');
/* The agent, its default model, and the model each stage starts on. Triage, Build and Repair have their own route in the
   shared factory file; the other stages use the default, and work that runs the product or pushes goes to Codex while
   Cursor cannot. Codex keeps its own stage choices, separate from Cursor's factory routes. */
function agentRows(){
 const routing=factoryData('/api/factory')?.data?.config?.routing||{},cursor=selectedAgent()==='cursor',blocked=Boolean(state.settings?.cursorWriteBlocked);
 const base=state.settings?.model&&state.settings.model!=='auto'?modelLabel(state.settings.model):'Cursor default';
 const row=(t,h,c)=>`<div class="setting-row"><span><strong>${t}</strong><small>${h}</small></span>${c}</div>`;
 const choice=id=>{const c=connections[id],on=selectedAgent()===id,off=!on&&!c?.connected;
  return `<button type="button" data-do="agentChoice" data-value="${id}" aria-pressed="${on}"${off?` disabled title="Connect ${AGENT_NAMES[id]} to use it"`:''}>${AGENT_NAMES[id]}</button>`;};
 const cx=connections.codex,efforts=cx?.efforts||['high','xhigh','max','ultra'];
 const head=[row('Agent','Runs reviews, repairs and commands. A change applies to new runs.',`<div class="segmented" role="group" aria-label="Agent Warp Speed runs with">${choice('codex')}${choice('cursor')}</div>`),
  cursor?row('Default model','Every stage below without its own model uses this.',modelPick())
   :row('Repair reasoning','How much effort Codex spends working through a repair.',themedPick({id:'codex-effort',change:'codexEffort',label:'Codex reasoning effort',value:state.settings?.codexEffort||'xhigh',options:efforts.map(e=>({value:e,label:e==='xhigh'?'xhigh (default)':e}))}))].join('');
 if(!cursor)return codexAgentRows(head);
 const {featured,rest}=modelRows(cursorModels()),label=r=>r.effort?`${r.name} ${r.effort}`:r.name;
 const claude=/^claude-(opus|sonnet)-5-5-(low|medium|high|xhigh|max)$/,rank=r=>{const [,f,e]=claude.exec(r.id);return (f==='opus'?0:10)+['low','medium','high','xhigh','max'].indexOf(e);};
 const choices=[...[...featured,...rest].filter(r=>claude.test(r.id)).sort((a,b)=>rank(a)-rank(b)),...featured.filter(r=>!claude.test(r.id))];
 const pick=stage=>{const v=routing[stage]?.cursorModel||'',opts=[{value:'',label:`Default · ${base}`},...[...new Map(choices.map(r=>[r.id,r])).values()].map(r=>({value:r.id,label:label(r)}))];
  if(v&&!opts.some(o=>o.value===v))opts.push({value:v,label:modelLabel(v)});
  return themedPick({id:`stage-model-${stage}`,change:'stageModel',label:`${stage} model`,value:v,options:opts});};
 const fixed=t=>`<span class="stage-fixed">${esc(t)}</span>`,codex=`Codex · ${connections?.codex?.model||'Codex default'} · ${state.settings?.codexEffort||'xhigh'}`;
 const rows=[['Triage','Screens issues for ones worth a PR.',pick('triage')],['Research','Checks one issue before Build.',fixed(base)],
  ['Build','Opens the PR: writes the change and its tests.',pick('build')],['Repair','Fixes review comments, conflicts and CI, including the Repair agents Shepherd starts.',pick('repair')],
  ['Shepherd','Reads stalled PRs and writes the next step. It does not write code.',fixed(base)],['Learn and Memory','Improves Warp Speed\'s guidance from finished runs.',fixed(base)],
  ['Testing and pushes',blocked?'Runs the product and pushes from this machine. Full access is off for Cursor on your team, so these run on Codex.':'Runs the product and pushes from this machine.',fixed(blocked?codex:base)]];
 return `${head}<div class="setting-group">${rows.map(([t,h,c])=>row(t,h,c)).join('')}</div>`;
}
function codexSelectedModel(stage){
 const saved=state.settings?.codexModels||{},recommended=connections.codex?.recommended||{};
 return saved[stage]||saved.default||recommended[stage]||recommended.default||'gpt-6.2-sol';
}
function codexAgentRows(head){
 const models=connections.codex?.models||[],recommended=connections.codex?.recommended||{};
 const pick=stage=>themedPick({id:`codex-model-${stage}`,change:'codexStageModel',label:`Codex ${stage} model`,value:codexSelectedModel(stage),options:models.map(m=>({value:m.id,label:m.label+(recommended[stage]===m.id?' (recommended)':'')}))});
 const row=(title,help,control)=>`<div class="setting-row"><span><strong>${title}</strong><small>${help}</small></span>${control}</div>`;
 const stages=[['triage','Triage','Screens issues for ones worth a PR.'],['research','Research','Checks one issue before Build.'],['build','Build','Writes the change and tests.'],['repair','Repair','Fixes comments, conflicts and CI, including agents Shepherd starts.'],['review','Review','Reviews code and checks evidence.'],['shepherd','Shepherd','Reads stalled PRs and directs repair agents.'],['learn','Learn and Memory','Improves guidance from completed work.'],['testing','Testing and pushes','Runs the product and verifies changes.']];
 return head+row('Default model','Used by commands without a stage-specific choice.',pick('default'))+`<div class="setting-group">${stages.map(([key,title,help])=>row(title,help,pick(key))).join('')}</div>`;
}
async function saveQuotaProtection(patch){
 const list=document.querySelector('.quota-projects'),scroll=list?.scrollTop||0;
 try{state.settings=await api('/api/settings',{quotaProtection:patch});render();const next=document.querySelector('.quota-projects');if(next)next.scrollTop=scroll;toast('Quota priorities saved.');}catch(e){toast(e.message,'error');render();}
}
function quotaSettingsPanel(){
 const q=quotaSettings(state.settings),agent=selectedAgent(),h=quotaProtection(state,agent),o=state.quotaBudget?.[agent]?.observation;
 const known=o&&Number.isFinite(o.remainingPercent)&&Date.now()-Date.parse(o.at)<10*60000&&(!o.resetsAt||Date.parse(o.resetsAt)>Date.now());
 const allowance=known?`${o.remainingPercent}% remaining${o.windowMinutes?` · ${o.windowMinutes>=1440?`${Math.round(o.windowMinutes/1440)} day`:`${Math.round(o.windowMinutes/60*10)/10} hour`} window`:''}`:'Remaining allowance unavailable';
 const manual=q.manual[agent]?.until&&Date.parse(q.manual[agent].until)>Date.now();
 const projects=[...state.projects].filter(p=>p.queueTracked!==false).sort((a,b)=>Number(quotaPriority(b,state.settings))-Number(quotaPriority(a,state.settings))||a.name.localeCompare(b.name));
 return `<section class="panel" id="settings-quota"><header class="panel-head"><h3>Quota and project priorities</h3><button type="button" class="button ghost small" data-do="quotaRefresh">${icon('refresh')}Check quota</button></header>
  <div class="quota-summary"><strong>${h.active?'Priority projects only':'All eligible projects can run'}</strong><span>${esc(AGENT_NAMES[agent])} · ${esc(allowance)}</span><p>${h.active?`Other projects are held until ${esc(new Date(h.until).toLocaleDateString())}.`:'When allowance is low, reserve it for the projects you choose below.'} Explicit project pauses stay in place.</p></div>
  <label class="setting-row switch-setting"><span><strong>Protect priority capacity</strong><small>Automatically hold other projects when remaining allowance is low or quota is exhausted.</small></span><input type="checkbox" role="switch" data-change="quotaEnabled" ${q.enabled?'checked':''}><span class="switch" aria-hidden="true"></span></label>
  <div class="setting-row"><span><strong>Low allowance threshold</strong><small>Use the provider’s reported allowance. Token totals and estimated spending do not determine this percentage.</small></span><label class="quota-threshold"><input class="field narrow" type="number" min="1" max="99" step="1" data-change="quotaThreshold" value="${q.threshold}" aria-label="Low allowance threshold">%</label></div>
  <label class="setting-row switch-setting"><span><strong>Manual priority-only mode</strong><small>Use this when the provider cannot report remaining allowance. Holds last until the first day of next month.</small></span><input type="checkbox" role="switch" data-change="quotaConserve" ${manual?'checked':''}><span class="switch" aria-hidden="true"></span></label>
  <div class="quota-project-head"><strong>Priority projects</strong><small>${projects.filter(p=>quotaPriority(p,state.settings)).length} selected · both NemoClaw lines are selected by default</small></div>
  <div class="quota-projects">${projects.map(p=>`<label><input type="checkbox" data-change="quotaProject" value="${esc(p.id)}" ${quotaPriority(p,state.settings)?'checked':''}><span><strong>${esc(p.name)}</strong><small>${esc(p.branch||p.repo)}</small></span></label>`).join('')}</div>
  <p class="hint pad settings-foot">Quota is tracked separately for Codex and Cursor. In-progress turns finish safely; held work resumes after reset. Priority does not bypass a provider’s hard limit.</p>
 </section>`;
}
function settingsPage(){
 const gh=connections.github,cx=connections.codex,cu=connections.cursor,theme=document.documentElement.dataset.theme;
 const conn=(ic,name,ok,detail,label)=>`<div class="connection"${label==='Checking…'?' aria-busy="true"':''}><span class="connection-icon">${icon(ic)}</span><span><strong>${name}</strong><small>${esc(detail)}</small></span>${badge(label,label==='Checking…'?'muted':ok?'green':'amber')}</div>`;
 const row=(title,help,control='')=>`<div class="setting-row"><span><strong>${title}</strong>${help?`<small>${help}</small>`:''}</span>${control}</div>`;
 return `${pageHeader('Settings','Connections, the AI agent, where your code lives, and how the page looks.')}
 <div class="settings-stack">
  <section class="panel" id="settings-connections"><header class="panel-head"><h3>Connections</h3><button type="button" class="button ghost small" data-do="checkConnection">${icon('refresh')}Check again</button></header>
   <div class="settings-connections-grid">
    ${conn('github','GitHub',gh?.connected,!gh?'Checking sign-in…':gh.connected?gh.login:'Run gh auth login in your terminal',!gh?'Checking…':gh.connected?'Connected':'Not connected')}
    ${[['codex','sparkles',cx],['cursor','terminal',cu]].map(([id,ic,c])=>conn(ic,AGENT_NAMES[id],c?.connected,!c?'Checking sign-in…':c.connected?(id==='cursor'?c.account||c.method:c.method)||'Signed in':c.message||'Not connected',!c?'Checking…':c.connected?'Connected':c.state==='missing'?'Not installed':c.state==='signed-out'?'Sign-in needed':'Check needed')).join('')}
   </div>
   ${[['codex',cx],['cursor',cu]].map(([id,c])=>agentSetupSteps(id,c)).join('')}
   <p class="hint pad settings-foot">${cx?.verifiedAt?`Checked ${relative(cx.verifiedAt)}. `:''}Checks sign-in only. No agents are started.</p>
  </section>
  <section class="panel" id="settings-agent"><header class="panel-head"><h3>AI agent</h3></header>
   ${agentRows()}
   ${connections[selectedAgent()]&&!connections[selectedAgent()].connected?`<p class="error-text agent-warning">${AGENT_NAMES[selectedAgent()]} is not ready. Runs will fail until it is connected.</p>`:''}
   ${row('Agents at once','Up to 20. Others wait for a free slot.',`<input class="field narrow" type="number" min="1" max="20" step="1" data-change="maxAgents" value="${maxAgents()}" aria-label="Agents at once">`)}
   ${herdrRow()}
   ${row('Keys for testing runs','Where Warp Speed reads NVIDIA_INFERENCE_API_KEY and NVIDIA_API_KEY for testing runs. A testing run gets placeholders, and Warp Speed\'s proxy adds the real key only on requests to NVIDIA\'s inference hosts, unless the project\'s factory file sets secrets.real. Other runs get neither.',themedPick({id:'test-keys',change:'testKeys',label:'Where testing keys come from',value:testKeys(),options:[{value:'keychain',label:'macOS Keychain'},{value:'environment',label:'Environment'}]}))}
  </section>
  ${quotaSettingsPanel()}
  <section class="panel" id="settings-code"><header class="panel-head"><h3>Where your code lives</h3></header>
   <form id="settings-form" class="settings-form">
    <label class="field-label" for="settings-worktrees">Worktree folder</label>
    <div class="field-with-button"><input class="field" id="settings-worktrees" name="worktreeRoot" value="${esc(state.settings.worktreeRoot||'')}" placeholder="/Users/you/oss/worktrees"><button class="button primary" type="submit">Save</button></div>
    <p class="hint">Each project gets its own folder here, named after its owner and repository. Its clone lives in checkout, and every run gets a folder beside it named after its PR or issue.</p>
    <p class="error-text" role="alert" data-form-error></p>
   </form>
   ${projectFolders()}
  </section>
  <div id="settings-you">${profileCard()}</div>
  <section class="panel" id="settings-appearance"><header class="panel-head"><h3>Appearance</h3></header>
   ${row('Theme','Auto is light from 7 AM to 7 PM. Saved on this device.',segmented('themeChoice',[['auto','Auto'],['light','Light'],['dark','Dark']],document.documentElement.dataset.themeMode||theme))}
   ${row('Page style','Crayon looks hand drawn. Whiskers adds the cat.',segmented('styleChoice',Object.entries(STYLE_NAMES),pageStyle()))}
   <label class="setting-row switch-setting"><span><strong>Reduce motion</strong><small>Calmer animations and a still merge celebration.</small></span><input type="checkbox" role="switch" data-change="reducedMotion" ${state.settings.reducedMotion?'checked':''}><span class="switch" aria-hidden="true"></span></label>
  </section>
  <section class="panel" id="settings-skills"><header class="panel-head"><h3>Skill library</h3><button class="button ghost small" data-do="nav" data-page="skills">${icon('book')}Browse skills</button></header>
   <p class="hint pad settings-foot">Skills and project guidance that agents and chat commands share.</p>
  </section>
 </div>`;
}

/* ───────────────────────── Modal, toast, celebration ───────────────────────── */

function openModal(content,{kind='dialog',label='',render:renderer=null}={}){
 modalRender=renderer;
 modal.className=kind;
 if(label)modal.setAttribute('aria-labelledby',label);else modal.removeAttribute('aria-labelledby');
 modal.innerHTML=`<button class="icon-button modal-close" data-do="closeModal" aria-label="Close">${icon('x')}</button><div class="modal-body">${content}</div>`;
 if(!modal.open)modal.showModal();
}
function refreshModal(){
 if(!modal.open||!modalRender)return;
 const body=modal.querySelector('.modal-body'),top=body?.scrollTop||0;
 const focus=body?.contains(document.activeElement)&&document.activeElement.id,{selectionStart:from,selectionEnd:to}=focus?document.activeElement:{};
 if(body){body.innerHTML=modalRender();body.scrollTop=top;}
 const back=focus&&document.getElementById(focus);
 if(back){back.focus();if(from!=null)try{back.setSelectionRange(from,to);}catch{}}
}
function openOnboarding(){
 openModal(onboardingDialog(),{kind:'wide onboarding-dialog',label:'onboarding-title',render:onboardingDialog});
 document.getElementById('onboarding-repository')?.focus();
}
modal.addEventListener('close',()=>{modalRender=null;});
modal.addEventListener('click',e=>{if(e.target===modal)modal.close();});

const cursorFileURL=path=>'cursor://file'+String(path).split('/').map(encodeURIComponent).join('/');
const macClipboard=()=>window.webkit?.messageHandlers?.warpSpeedClipboard;
function copyWorkspaceText(text){
 const bridge=macClipboard();
 return bridge?bridge.postMessage({text}):navigator.clipboard.writeText(text);
}
async function copyWorkspaceImage(blob){
 const bridge=macClipboard();
 if(!bridge)return navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
 const image=await blob;
 const png=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.addEventListener('load',()=>resolve(String(reader.result).split(',')[1]),{once:true});
  reader.addEventListener('error',()=>reject(reader.error),{once:true});
  reader.readAsDataURL(image);
 });
 await bridge.postMessage({png});
}
let toastTimer,sharing=false;
// The clipboard gets the picture while the click still counts as a user gesture; a browser that refuses gets a download.
async function shoot(t,el,what,name){
 if(t.disabled)return;t.disabled=true;
 const blob=capturePage({clip:el});
 try{await copyWorkspaceImage(blob);toast(`${what} picture copied. Paste it into Codex.`);}
 catch{try{const a=document.createElement('a');a.href=URL.createObjectURL(await blob);a.download=`warpspeed-${name}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);toast(`${what} picture downloaded. Attach it in Codex.`);}
  catch(e){toast(`Could not capture the ${what.toLowerCase()}: ${e.message||'the image could not be drawn.'}`,'error');}}
 finally{t.disabled=false;}
}
function toast(message,tone='default'){
 const el=document.querySelector('#toast');
 if(tone!=='error'&&el.classList.contains('error-toast')&&el.classList.contains('visible'))return;
 clearTimeout(toastTimer);
 el.classList.toggle('error-toast',tone==='error');el.setAttribute('role',tone==='error'?'alert':'status');
 el.innerHTML=`${icon(tone==='error'?'alert':'check')}<span>${esc(message)}</span><button aria-label="Dismiss notification">${icon('x')}</button>`;
 el.querySelector('button').onclick=()=>el.classList.remove('visible');
 el.classList.add('visible');toastTimer=setTimeout(()=>el.classList.remove('visible'),tone==='error'?10000:5000);
}
function celebrate(message){
 toast(message);if(reducedMotion())return;
 const el=document.querySelector('#confetti');
 el.innerHTML=Array.from({length:70},(_,i)=>`<i style="--x:${Math.random()*100}vw;--delay:${Math.random()*.8}s;--rot:${Math.random()*720-360}deg;--color:${['#a78bfa','#34d399','#fbbf24','#60a5fa','#f472b6'][i%5]};--drift:${Math.random()*300-150}px"></i>`).join('');
 setTimeout(()=>el.innerHTML='',4500);
}
// One toast per new review request, remembered across reloads; the first sync only records what already waits.
function notifyReviewRequests(){
 const items=state.reviewRequests?.items;if(!items)return;
 // A re-review is keyed by when it was asked, so asking again after a review notifies again.
 const id=i=>i.reReview?`${i.url}@${i.requestedAt}`:i.url;
 const raw=localStorage.getItem('warpspeed-review-seen'),seen=new Set(JSON.parse(raw||'[]'));
 const fresh=raw?items.filter(i=>!seen.has(id(i))):[];
 for(const i of fresh.slice(0,3)){
  const who=i.requestedBy?'@'+i.requestedBy:'Someone',whom=i.team?`your team ${i.team}`:'you';
  const text=i.reReview?`${who} asked ${whom} to re-review #${i.number}: ${i.title}. ${reReviewSince(i)}`:`${who} asked ${whom} to review #${i.number}: ${i.title}. Open the Review tab to start.`;
  toast(text);
  window.webkit?.messageHandlers?.warpSpeed?.postMessage({type:'review',title:i.reReview?`Re-review #${i.number}`:`Review #${i.number}`,body:text,tag:id(i)});
  if(!window.webkit?.messageHandlers?.warpSpeed&&document.hidden&&'Notification' in window&&Notification.permission==='granted'){try{const n=new Notification(i.reReview?`Re-review #${i.number}`:`Review #${i.number}`,{body:text,tag:id(i)});n.onclick=()=>{window.focus();n.close();};}catch{}}
 }
 if(fresh.length>3)toast(`${fresh.length-3} more review requests are waiting in the Review tab.`);
 localStorage.setItem('warpspeed-review-seen',JSON.stringify([...new Set([...items.map(id),...seen])].slice(0,200)));
}
const reviewMode=p=>['copilot','autopilot'].includes(p?.reviewMode)?p.reviewMode:'off';
const REVIEW_MODE_TEXT={
 autopilot:'Autopilot: each new request, and each re-request after a review, is reviewed and the agent posts its decision on GitHub. It approves only when every approval gate passes, otherwise it comments or requests changes.',
 copilot:'Copilot: each new request, and each re-request after a review, is reviewed and the agent drafts the review here. You read it, then approve or comment.',
 off:'Off: Warp Speed only notifies you. Hit Review on a PR to get a draft.'};
async function setReviewMode(p,mode){
 if(!state.capabilities?.reviewMode)return toast('Server update pending. Warp Speed reloads after the running agent finishes; then choose the mode again.','error');
 try{await api(`/api/projects/${encodeURIComponent(p.id)}/review-mode`,{mode});p.reviewMode=mode;render();
  toast(mode==='off'?'Review Autopilot and Copilot are off. Warp Speed only notifies you.':`${mode==='autopilot'?'Autopilot':'Copilot'} is on for ${p.name}. Waiting requests are picked up within a minute.`);}
 catch(e){toast(e.message,'error');}
}
const reviewRequestsFor=p=>(state.reviewRequests?.items||[]).filter(i=>!p||i.projectId===p.id);
function celebrateNew(){
 const seen=JSON.parse(localStorage.getItem('warpspeed-celebrated')||'[]');
 for(const c of state.celebrations||[])if(!seen.includes(c.id)){seen.push(c.id);celebrate(`${c.title} landed. Confirmed by GitHub.`);}
 localStorage.setItem('warpspeed-celebrated',JSON.stringify(seen));
}

/* ───────────────────────── Actions ───────────────────────── */

async function syncProject(p,quiet=false){
 try{const result=await api(`/api/projects/${p.id}/sync`,{});await load();if(result.error)toast(result.error,'error');else if(!quiet)toast(`${p.name}: ${plural(result.openCount,'open PR')} read from GitHub.`);}
 catch(e){toast(e.message,'error');}
}
async function startCommand(data,success){
 const run=await api('/api/commands',data);
 state.runs=[run,...state.runs];
 toast(success||`${runTitle(run)} started.`);
 await load();
 return run;
}
function setTheme(mode){
 const root=document.documentElement;
 root.dataset.themeMode=mode;root.dataset.theme=mode==='auto'?window.warpspeedTheme?.byClock()||'light':mode;localStorage.setItem('warpspeed-theme',mode);
 window.warpspeedStyle?.paintMeta();
 render();
}
function setStyle(style){
 const next=window.warpspeedStyle?.set(style)||'normal';
 music.setTheme(next);markGame();
 render();styleMenu.paint();
 toast(`Style: ${STYLE_NAMES[next]}`);
}

const actions={
 nav:t=>go(t.dataset.page),
 runContext:async t=>{
  const run=state.runs.find(r=>r.id===t.dataset.run);if(!run)return;
  const view=ctxView={id:run.id,title:run.command||runAction(run)||'',data:null,sel:0,focus:'',live:false};
  const draw=()=>contextView(view.data,view);
  openModal(draw(),{kind:'drawer ctx-drawer',label:'dialog-title',render:draw});
  const open=()=>ctxView===view&&modal.open;
  // While the run is live the session log keeps growing, so the drawer rereads it until the run ends.
  for(;;){
   view.live=state.runs.find(r=>r.id===run.id)?.status==='running';
   try{view.data=await api(`/api/runs/${encodeURIComponent(run.id)}/context`);}catch(err){if(!view.data||view.data.error)view.data={error:err.message};}
   if(!open())return;refreshModal();
   if(!view.live)return;
   await new Promise(r=>setTimeout(r,5000));if(!open())return;
  }
 },
 ctxStep:t=>{if(!ctxView?.data)return;ctxView.sel=+t.dataset.i;refreshModal();},
 ctxRegion:t=>{if(!ctxView?.data)return;ctxView.focus=ctxView.focus===t.dataset.region?'':t.dataset.region;refreshModal();},
 heroGem:t=>{if(t.dataset.page==='nudge'){ui.projectId='all';go('nudge');if(t.dataset.filter){ui.flowFocus={key:t.dataset.filter,until:Date.now()+2500};render();setTimeout(render,2600);requestAnimationFrame(()=>document.querySelector(`.shepherd-flow [data-flow="${t.dataset.filter}"]`)?.scrollIntoView({block:'center',behavior:'smooth'}));}return;}
  if(t.dataset.page==='prs'){ui.projectId='all';ui.prState=t.dataset.filter==='merged'?'merged':'open';ui.prNeedsYou=t.dataset.filter==='needs';if(ui.prState==='merged')loadHistory();}go(t.dataset.page);},
 // While projects are being picked on the home page, a card click adds or removes it instead of opening it.
 openProject:t=>{
  const id=t.dataset.id,p=state.projects.find(x=>x.id===id);
  if(ui.page==='projects'&&ui.batch.ids.size&&p?.queueTracked!==false){ui.batch.ids.has(id)?ui.batch.ids.delete(id):ui.batch.ids.add(id);render();return;}
  setProject(id);ui.tab=t.dataset.tab||'prs';go('workspace');
 },
 mapView:t=>{ui.mapView=t.dataset.value;ui.mapFocus=null;if(ui.mapView==='pr'&&!ui.mapPR){const p=project();ui.mapPR=p?(liveEntries(p,{all:true})[0]?.pr||mapLandedPRs(p,mapDays())[0])?.id||null:null;}render();},
 mapPR:t=>{ui.mapPR=t.dataset.value;ui.mapView='pr';ui.mapFocus=null;render();},
 mapFocus:t=>{ui.mapFocus=ui.mapFocus===t.dataset.value?null:t.dataset.value;render();},
 mapDays:t=>{ui.mapDays=Number(t.dataset.value);render();},
 churnDays:t=>{ui.churnDays=Number(t.dataset.value);render();},
 mapPick:t=>{ui.mapPick=t.dataset.id||null;render();},
 mapDisc:t=>{const k=t.dataset.key;ui.mapDisc=ui.mapDisc||new Set();ui.mapDisc.has(k)?ui.mapDisc.delete(k):ui.mapDisc.add(k);render();},
 mapRefresh:()=>{const p=project();if(p){const cm=mapEntry(p);delete cm.sets.open;cm.error='';loadCodemap(p,true);}render();},
 tab:t=>{ui.tab=t.dataset.value;if(ui.tab==='receipt')receiptUI?.enter();else receiptUI?.leave();writeRoute(true);render();document.getElementById('tab-'+ui.tab)?.focus({preventScroll:true});},
 nudgePeriod:t=>{ui.nudgePeriod=t.dataset.value;localStorage.setItem('warpspeed-nudge-period',ui.nudgePeriod);render();},
 projectSort:t=>{ui.projectSort=t.dataset.value;localStorage.setItem('warpspeed-project-sort',ui.projectSort);render();},
 onboardingOpen:()=>openOnboarding(),
 onboardingProject:t=>{modal.close();setProject(t.dataset.id);ui.tab='prs';go('workspace');},
 setupOpen:()=>openSetup(),
 setupCheck:()=>{setupCapture();setupState.data=null;refreshModal();loadSetup();},
 setupBack:()=>{setupCapture();setupState.step=Math.max(0,setupState.step-1);setupState.error='';refreshModal();},
 setupNext:()=>{
  setupCapture();const a=setupState.answers;
  if(setupState.step===2&&(!a.name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email||''))){setupState.error='Enter your name and an email address.';return refreshModal();}
  if(setupState.step===3&&!(a.checkouts||'').startsWith('/')){setupState.error='Enter the checkout folder as a full path.';return refreshModal();}
  setupState.error='';setupState.step++;refreshModal();
 },
 setupFinish:async()=>{
  setupCapture();const a=setupState.answers;setupState.saving=true;setupState.error='';refreshModal();
  try{await api('/api/setup',{name:a.name,email:a.email,checkouts:a.checkouts,searchRoots:a.searchRoots||'',agent:a.agent,...(a.agent==='cursor'?{model:a.model||''}:{}),projects:a.projects||[]});modal.close();toast('Warp Speed is set up.');await load();}
  catch(e){setupState.error=e.message;}
  setupState.saving=false;refreshModal();
 },
 discoverOpen:()=>{openModal(discoverDialog(),{label:'dialog-title',render:discoverDialog});if(!discoverState.data&&!discoverState.loading)loadDiscover(false);},
 discoverRefresh:()=>loadDiscover(true),
 discoverAdd:t=>{ui.onboardingRepository=t.dataset.url;ui.onboardingError='';openOnboarding();},
 syncProject:()=>{const p=project();if(p)syncProject(p);},
 projectSkills:()=>{ui.skillGroup='project:'+ui.projectId;ui.skillQuery='';go('skills');},
 prFilter:t=>{ui.prFilter=t.dataset.value;writeRoute();render();if(ui.prFilter==='closed')loadClosedWeeks();},
 // A third click on the same column goes back to the default order: who acts next.
 prSort:t=>{const k=t.dataset.k,s=ui.prSort||{};ui.prSort=s.key!==k?{key:k,dir:1}:s.dir>0?{key:k,dir:-1}:{key:'',dir:1};render();},
 assignedFilter:t=>{ui.assignedFilter=t.dataset.value;render();},
 assignedRefresh:()=>loadAssigned(receiptScope(),true),
 olderClosed:()=>{ui.closedWeeks++;render();loadClosedWeeks();},
 loadHistory:()=>project()?loadClosedWeeks(true):loadHistory(true),
 clearSelection:()=>{ui.selectedPRs=[];render();},
 openAction:t=>t.dataset.action==='testing'?testSelected():actionDialog(t.dataset.action),
 runEvidence:t=>startTesting(state.prs.find(p=>p.id===t.dataset.id)),
 approveGpu:t=>{const pr=state.prs.find(p=>p.id===t.dataset.id),g=pr&&gpuProposal(pr,testingFor(pr));
  if(g)startTesting(pr,g.type);},
 chainMove:t=>{const f=t.form?.elements,prefs={publish:f?.publish?.checked,merge:f?.merge?.checked,workspace:f?.workspace?.value};const ids=ui.selectedPRs,i=ids.indexOf(t.dataset.id),j=i+Number(t.dataset.dir);if(i>=0&&j>=0&&j<ids.length)[ids[i],ids[j]]=[ids[j],ids[i]];actionDialog('chain',prefs);},
 prDetail:t=>prDetail(t.dataset.id),
 reloadReadiness:t=>loadReadiness(t.dataset.id),
 jlReplayCommits:t=>{document.activeElement?.blur();jlPlayCommits(Number(t.dataset.n)||1);},
 jlRefresh:()=>{document.activeElement?.blur();jlRefresh();},
 jlRecord:t=>{
  const n=Number(t.dataset.n)||1,e=(jlLiveNow()||[]).find(x=>x.pr.id===jl.livePr);document.activeElement?.blur();
  const slug=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'project';
  recordJourney({target:()=>document.getElementById('journey-live'),bounds:jlRecBounds,heading:()=>{const x=(jlLiveNow()||[]).find(q=>q.pr.id===jl.livePr)?.pr||e?.pr;const p=projectOf(x);return x?`${p?.name||x.repo} · #${x.number} ${x.title}`:document.title;},play:()=>{jl.tlQueued=e?.pr.id||null;jlPlayCommits(n);},
   title:`${slug(projectOf(e?.pr)?.name||e?.pr.repo.split('/')[1])}-pr-${e?.pr.number||''}`,
   // The stations and the timeline replay together, from the moment the file begins.
   ready:()=>{const rp=jlRoots.get('guide')?.replay,ok=!rp||Boolean(rp.begun);if(ok&&jl.tlQueued){const id=jl.tlQueued;jl.tlQueued=null;if(tlCard(id))jlTimelinePlay(id);}return ok;},
   audio:()=>{if(!music.on)return null;const ctx=audioContext();if(!ctx||ctx.state!=='running')return null;const d=ctx.createMediaStreamDestination();return {stream:d.stream,off:music.attach({context:ctx,destination:d})};},
   // The file ends once both replays have finished.
   done:()=>{const lane=jlRoots.get('guide');return !lane?.replay&&!islandOpen(lane?.island)&&!lane?.burstWait&&!bursting()&&!jl.tlPlay&&!jl.tlQueued;},
   onChange:()=>{if(!journeyRecording()){jl.tlQueued=null;if(jl.tlPlay){const el=tlCard(jl.tlPlay.id);jl.tlPlay=null;if(el)tlFit(el,false);}}jlRecUi();},onError:m=>toast(m,'error')});
 },
 openTesting:t=>{const pr=state.prs.find(p=>p.id===t.dataset.id);if(pr)openModal(testingDialog(pr),{kind:'wide testing-dialog',label:'dialog-title',render:()=>testingDialog(pr)});},
 testingTab:t=>{testingTabs.set(t.dataset.id,t.dataset.tab);refreshModal();},
 postTesting:async t=>{const id=t.dataset.id,c=testingCache.get(id),d=c?.data?.draft,text=document.getElementById('testing-draft')?.value.trim();if(!d||!text)return;
  t.disabled=true;try{const out=await api(`/api/prs/${id}/comment`,{key:d.key,body:text});c.data.draft={...d,body:text,posted:{at:new Date().toISOString(),url:out.url}};toast(`Posted the testing comment on #${out.number}.`);refreshModal();}catch(e){t.disabled=false;toast(e.message,'error');}},
 copyTesting:async t=>{const c=document.getElementById('testing-draft')?.value||testingCache.get(t.dataset.id)?.data?.comment;if(!c)return;try{await copyWorkspaceText(c);const l=t.querySelector('span');l.textContent='Copied';setTimeout(()=>{if(l.isConnected)l.textContent='Copy';},1800);}catch{toast('Could not copy: select the comment and copy it.');}},
 downloadTesting:t=>{
  const pr=state.prs.find(p=>p.id===t.dataset.id);
  const files=testingCache.get(pr?.id)?.data?.images||[];
  if(!files.length)return;
  const desktop=window.webkit?.messageHandlers?.warpSpeedTestingDownloads;
  if(desktop){
   desktop.postMessage({urls:JSON.stringify(files.map(f=>testingSrc(pr,f,true)))});
   return;
  }
  for(const f of files){const a=document.createElement('a');a.href=testingSrc(pr,f,true);a.download=f.name;document.body.append(a);a.click();a.remove();}
 },
 laneDetail:t=>{const c=laneDetails.get(t.dataset.key);if(!c)return;openModal(laneDetailDialog(c),{kind:'dialog lane-detail-dialog',label:'dialog-title'});},
 selfImprove:t=>{const pr=state.prs.find(p=>p.id===t.dataset.id);if(pr)selfImproveDialog(pr);},
 applySelfFixes:async t=>{
  const pr=state.prs.find(p=>p.id===t.dataset.id),run=state.runs.find(r=>r.id===t.dataset.run),project=pr&&state.projects.find(q=>q.repo?.toLowerCase()===pr.repo.toLowerCase());if(!run||!project)return;
  const picked=selfPicks.get(run.id)||new Set(),fixes=selfFindings(run).filter(f=>f.pickable&&picked.has(f.i)).map(({fix,problem,proposal,file,evidence})=>({fix,problem,proposal,file:file||'',evidence:Array.isArray(evidence)?evidence.join(', '):evidence||''}));
  if(!fixes.length)return;
  try{await api('/api/commands',{command:'learn',target:project.id,prIds:[pr.id],intent:'self-apply',fixes});selfPicks.delete(run.id);toast(`Applying ${plural(fixes.length,'fix','fixes')} from #${pr.number}.`);await load();refreshModal();}catch(e){toast(e.message,'error');}
 },
 clearRetryPicks:()=>{retryPicks.clear();render();},
 clearLaunchTicks:()=>{launchTicks.delete(project()?.id);render();},
 resumeLaunch:async t=>{
  const run=state.runs.find(r=>r.id===t.dataset.id),p=run&&launchProject(run);if(!p||!run.issueUrls?.length)return;
  t.disabled=true;
  try{const next=await startCommand({command:'launch',target:p.id,resumeRunId:run.id,resumeConversation:true},`Resuming the launch for ${run.issueUrls.map(u=>'#'+u.split('/').pop()).join(', ')} where it stopped.`);launchNews.delete(run.id);expandedIssueRuns.add(next.id);render();}catch(e){t.disabled=false;toast(e.message,'error');}
 },
 retryLaunch:async t=>{
  const run=state.runs.find(r=>r.id===t.dataset.id),p=run&&launchProject(run);if(!p||!run?.issueUrls?.length)return;
  t.disabled=true;
  try{const next=await startCommand({command:'launch',target:p.id,issueTask:'implement',issueUrls:run.issueUrls,publish:Boolean(run.permissions?.publish),...(run.planRunId?{planRunId:run.planRunId}:{})},`Launching ${run.issueUrls.map(u=>'#'+u.split('/').pop()).join(', ')} again.`);launchNews.delete(run.id);expandedIssueRuns.add(next.id);render();}catch(e){t.disabled=false;toast(e.message,'error');}
 },
 retryResearch:async t=>{
  const p=project(),ids=t.dataset.ids.split(' '),urls=[...new Set(state.runs.filter(r=>ids.includes(r.id)).flatMap(r=>r.issueUrls||[]))];if(!p||!urls.length)return;
  t.disabled=true;
  try{const run=await startCommand({command:'status',target:p.id,issueTask:'assess',issueUrls:urls},`Researching ${plural(urls.length,'issue')} again. Warp Speed pauses with a fresh brief for you.`);ids.forEach(id=>retryPicks.delete(id));expandedIssueRuns.add(run.id);render();}catch(e){t.disabled=false;toast(e.message,'error');}
 },
 startSelfImprove:async t=>{
  const pr=state.prs.find(p=>p.id===t.dataset.id),project=pr&&state.projects.find(q=>q.repo?.toLowerCase()===pr.repo.toLowerCase());if(!project)return;
  t.disabled=true;
  try{await api('/api/commands',{command:'learn',target:project.id,prIds:[pr.id],intent:'self-improve'});modal.close();toast(`Self-improve started for #${pr.number}.`);await load();}
  catch(e){toast(e.message,'error');t.disabled=false;}
 },
 jlStationGo:t=>{
  const root=t.closest('.jl'),s=Number(t.dataset.station);if(!root)return;
  if(root.querySelector('.jl-stage.mode-live')){journeyApply(true,{from:s});setTimeout(()=>window.warpspeedCat?.ride?.(),250);return;}
  const i=journeyScenes[jl.mode].findIndex(q=>q[0]===s);if(i<0)return;
  jl.playing=true;journeyGo(i);
 },
 watchPR:async t=>{const on=t.dataset.value==='on';try{await api(`/api/prs/${t.dataset.id}/watch`,{watch:on});await load();toast(on?'Watching only. Warp Speed shows this PR’s checks and will not act on it.':'Stopped watching. Warp Speed can suggest and run work on this PR again.');}catch(e){toast(e.message,'error');}},
 toggleReadiness:t=>{const id=t.dataset.id,pr=state.prs.find(p=>p.id===id);if(ui.readyOpen.has(id))ui.readyOpen.delete(id);else{ui.readyOpen.add(id);if(readinessCache.get(id)?.head!==pr?.headRefOid)loadReadiness(id);}render();},
 markReady:t=>markReadyDialog(t.dataset.id),
 liveMarkReady:t=>{const id=t.dataset.id;t.disabled=true;Promise.resolve(loadReadiness(id)).then(()=>{const x=readinessCache.get(id);if(x?.canMarkReady)markReadyDialog(id);else{toast(x?.failed||x?.summary?.detail||'This PR is not ready to mark yet.');t.disabled=false;}});},
 dismissLiveDock:()=>{if(liveDockKey)liveDockDismissed.add(liveDockKey);document.querySelector('.live-dock')?.remove();},
 confirmMarkReady:async t=>{
  const id=t.dataset.id,err=document.querySelector('[data-form-error]');t.disabled=true;if(err)err.textContent='';
  try{const {pr:fresh,readiness}=await api(`/api/prs/${id}/ready`,{});const i=state.prs.findIndex(p=>p.id===id);if(i>=0)state.prs[i]=fresh;evidenceCache.set(id,fresh.evidence||{});readinessCache.set(id,readiness);render();toast(`#${fresh.number} is ready for review. Post-promotion checks are tracked below.`);prDetail(id);}
  catch(e){t.disabled=false;if(err)err.textContent=e.message;}
 },
 workOnPR:t=>{const pr=state.prs.find(p=>p.id===t.dataset.id),p=pr&&projectOf(pr);if(!p)return;setProject(p.id);ui.tab='prs';ui.prFilter=pr.state!=='OPEN'?'closed':t.closest('[data-flow="stalled"]')?'stalled':'open';ui.selectedPRs=pr.state==='OPEN'?[pr.id]:[];go('workspace');},
 localRun:async t=>{t.disabled=true;try{await api(`/api/prs/${t.dataset.id}/run`,{action:t.dataset.kind});toast(`${ACTIONS[t.dataset.kind].label} started. The report streams below.`);await load();}catch(e){toast(e.message,'error');t.disabled=false;}},
 deleteTriage:t=>{const ids=t.dataset.ids.split(' ').filter(Boolean),n=ids.length,runs=state.runs.filter(r=>ids.includes(r.id)),triage=runs.length&&runs.every(r=>r.issueTask==='discover');
  const kind=triage?'triage run':runs.every(r=>r.issueTask==='assess')?'research run':runs.every(r=>r.issueTask==='implement')?'launch':'run';
  const what=triage?`${n>1?'Their results and shortlists':'Its results and shortlist'} leave Warp Speed, and the next triage screens every open issue again. Research and Launch runs stay.`:`${n>1?'Their briefs, reports and logs':'Its brief, report and log'} leave Warp Speed. The issues stay in Triage, so you can research or launch them again.`;
  openModal(`<form id="triage-delete-form" class="dialog-form" data-ids="${esc(ids.join(' '))}"><header class="dialog-head"><span class="dialog-icon">${icon('trash')}</span><div><h2 id="dialog-title">${n>1?`Delete ${plural(n,kind,kind==='launch'?'launches':undefined)}?`:`Delete this ${kind}?`}</h2><p>${what} Nothing on GitHub changes.</p></div></header><p class="error-text" role="alert" data-form-error></p><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button danger" type="submit">${icon('trash')}Delete</button></footer></form>`,{label:'Delete triage runs'});},
 stopScreening:async t=>{t.disabled=true;try{await api(`/api/runs/${t.dataset.id}/enough`,{});toast('Stopping screening. The issues checked so far are kept.');await load();}catch(e){toast(e.message,'error');t.disabled=false;}},
 stopRun:async t=>{t.disabled=true;try{await api(`/api/runs/${t.dataset.id}/stop`,{});toast('Stopping the run…');await load();}catch(e){toast(e.message,'error');t.disabled=false;}},
 stopBatch:async t=>{t.disabled=true;try{await api(`/api/project-runs/${t.dataset.id}/stop`,t.dataset.project?{projectId:t.dataset.project}:{});toast(t.dataset.project?'Stopping that project…':'Stopping all projects…');await load();}catch(e){toast(e.message,'error');t.disabled=false;}},
 journeyStage:t=>{journeySelection.set(t.dataset.run,t.dataset.stage);render();refreshModal();},
 journeyFollow:t=>{journeySelection.delete(t.dataset.run);render();refreshModal();},
 triageMore:async t=>{t.disabled=true;try{const run=await startCommand({command:'status',target:ui.projectId,issueTask:'discover',issueUrls:[],continueRunId:t.dataset.id},'Checking the next issues. Results appear below when the agent finishes.');expandedIssueRuns.add(run.id);}catch(e){toast(e.message,'error');t.disabled=false;}},
 findIssues:async t=>{t.disabled=true;try{const run=await startCommand({command:'status',target:ui.projectId,issueTask:'discover',issueUrls:[]},'Triaging issues. Results appear below when the agent finishes.');expandedIssueRuns.add(run.id);}catch(e){toast(e.message,'error');t.disabled=false;}},
 assignIssue:async t=>{const p=project();if(!p)return;const pick=issuePicks.get(p.id)||{};pick.assigning=true;issuePicks.set(p.id,pick);render();
  try{pick.issue=await api('/api/issues/assign',{project:p.id,number:Number(t.dataset.number)});pick.error='';toast(`#${pick.issue.number} is assigned to you once its PR lands.`);}catch(e){pick.error=e.message;}
  pick.assigning=false;render();},
 launchIssues:t=>{const p=project(),plan=t?.dataset?.plan?state.runs.find(r=>r.id===t.dataset.plan):null,planned=plan&&(plan.issueShortlist?.issues||[]).find(i=>i.url===t.dataset.url),picked=!plan&&t?.dataset?.url&&issuePicks.get(p.id)?.issue,one=planned||picked,urls=one?[one.url]:issueSelections.get(p.id)||[],ready=one?[one]:pickableIssues(p),mustResearch=!one&&urls.some(u=>researchableIssues(p).some(i=>i.url===u));
  openModal(`<form id="issue-launch-form" class="dialog-form" ${one?`data-url="${esc(one.url)}" data-number="${esc(one.number)}"`:''} ${plan?`data-plan="${esc(plan.id)}"`:''}><header class="dialog-head"><span class="dialog-icon">${icon(mustResearch?'search':'rocket')}</span><div><h2 id="dialog-title">${plan?'Move forward with':mustResearch?'Research':'Launch'} ${one?`#${esc(one.number)}`:plural(urls.length,'issue')}</h2><p>${plan?'The agent follows the research checklist you approved, rechecking each fact and gate first.':mustResearch?'Read-only. The agent rechecks each issue on current main, then pauses with a brief and checklist. Issues it confirms ready can move forward from there.':'Warp Speed rechecks readiness, then implements the eligible issues within the project’s limits.'}</p></div></header><section class="dialog-section"><ol class="picked-list">${urls.map(u=>{const i=ready.find(x=>x.url===u);return `<li><span class="num">#${esc(i?.number)}</span><span class="title" title="${esc(i?.title||u)}">${esc(i?.title||u)}</span></li>`;}).join('')}</ol></section><section class="dialog-section"><h3>Options</h3>${plan?keepGoing():mustResearch?pauseRow(true,{fixed:'Triage could not confirm every selected issue is ready, so Research rechecks them on current main first.'}):pauseRow(true)}${plan&&one?claimSection(p,one):''}</section>${agentLine()}<p class="error-text" role="alert" data-form-error></p><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit" ${(mustResearch?batchHolds([p.repo])||activeRuns().length>=maxAgents():urls.some(u=>issueBlocker(p.repo,u)))?'disabled':''}>${mustResearch?`${icon('search')}Run Research`:`${icon('rocket')}${plan?'Move forward':'Run Launch'}`}</button></footer></form>`,{label:'dialog-title'});},
 issuePublish:t=>{
  const run=state.runs.find(r=>r.id===t.dataset.id),p=(run&&runProjects(run)[0])||project(),has=id=>(p?.policy||[]).some(x=>x.id===id);
  const own=has('ai-own-description'),w=run?.savedWork;
  const diff=w?`git -C "${w.path}" show ${w.commit.slice(0,12)}`:'';
  openModal(`<form id="issue-publish-form" class="dialog-form" data-run="${esc(t.dataset.id)}" data-own="${own}"><header class="dialog-head"><span class="dialog-icon">${icon('rocket')}</span><div><h2 id="dialog-title">${own?'Your PR description':'Publish PR'}</h2><p>${own?`Your publish permission from the launch still stands. ${esc(p?.name||'This project')} does not allow AI-written PR text, so the one thing missing is a short description in your own words. Warp Speed then pushes and opens the PR.`:'Warp Speed rechecks your saved work, pushes it and opens the PR. The PR stays open for maintainer review.'}</p></div></header>${!state.capabilities?.issueRecovery?'<p class="hint" role="status">Server update pending. The active run must finish before Warp Speed can restart.</p>':''}
   ${w?`<div class="publish-saved"><small>Saved work</small><p><code>${esc(w.commit.slice(0,7))}</code>${w.branch?` on <code>${esc(w.branch)}</code>`:''}</p><p class="hint">${esc(w.path)}</p><div class="publish-diff"><code>${esc(diff)}</code><button type="button" class="button ghost small" data-do="copy" data-text="${esc(diff)}">${icon('copy')}Copy</button><a class="button ghost small" href="${cursorFileURL(w.path)}">${icon('external')}Open in Cursor</a></div></div>`:''}
   ${own?`<label class="field-label" for="publish-body">PR description, in your own words</label><textarea id="publish-body" name="prBody" class="field" rows="7" maxlength="8000" required placeholder="What the change does and why, in your words. Rough notes are fine."></textarea><div class="tidy-row"><button type="button" class="button ghost small" data-do="tidyDraft">${icon('sparkles')}Tidy my draft</button><button type="button" class="link-button" data-do="undoTidy" hidden>Undo</button><span class="hint" data-tidy-note role="status"></span></div>`:''}
   <p class="error-text" role="alert" data-form-error></p><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit" ${!state.capabilities?.issueRecovery||isBusy()?'disabled':''}>${own?'Publish with my description':'Publish PR'}</button></footer></form>`,{label:'dialog-title'});
 },
 // No tidy or suggest button here: a project that forbids AI-written commit messages gets only the user's own text.
 issueCommit:t=>{
  const run=state.runs.find(r=>r.id===t.dataset.id),p=(run&&runProjects(run)[0])||project(),waits=run?handoversOf(run):[],h=waits.find(x=>x.issueUrl===t.dataset.issue)||(!t.dataset.issue&&waits[0])||{};
  const issue=(run?.issueShortlist?.issues||[]).find(i=>i.url===h.issueUrl),number=String(h.issueUrl||'').split('/').pop();
  const diff=h.path?`git -C "${h.path}" diff HEAD`:'',url=h.issueUrl||'';
  // Context for the user's own words: the issue, what the launch reported and ran, and the diff. Never a drafted message.
  const brief=issue?.brief||state.runs.find(x=>x.id===run?.planRunId)?.issueShortlist?.issues?.find(i=>i.url===url)?.brief;
  const stat=h.stat||(h.files||[]).map(file=>({file})),counted=stat.filter(s=>s.add!=null),sum=k=>counted.reduce((a,s)=>a+s[k],0);
  const told=[issue?.reason&&['Launch report',issue.reason],brief?.explain&&['Research brief',brief.explain]].filter(Boolean);
  const notes=String(run?.output||'').split(/\n(?=\[WARPSPEED_STAGE:)/).filter(b=>/^\[WARPSPEED_STAGE:checks\]/.test(b)||b.includes(`#${number}`)).map(b=>stripStage(b.replace(/\[WARPSPEED_ISSUE\][^\n]*\n?/g,''))).filter(Boolean);
  const shared=(run?.issueUrls||[]).length>1,last=run&&url?lastTry(run,url):null;
  openModal(`<form id="issue-commit-form" class="commit-sheet" data-run="${esc(t.dataset.id)}" data-issue="${esc(url)}" data-resume="${canResumeLaunch(run)}">
   <div class="commit-context" tabindex="-1">
    <header class="commit-title"><p class="commit-eyebrow">${esc(p?.name||'This project')} · Commit message by you</p><h2 id="dialog-title"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">#${esc(number)}</a> ${esc(issue?.title||'')}</h2><p class="commit-summary" data-issue-summary>${icon('book')}<span class="muted">Reading the issue…</span></p></header>
    <dl class="commit-facts"><div><dt>Branch</dt><dd><code>${esc(h.branch||'unknown')}</code></dd></div><div><dt>Change</dt><dd data-diff-total>${counted.length?`${plural(stat.length,'file')} <span class="diff-count"><span class="add">+${sum('add')}</span><span class="del">-${sum('del')}</span></span>`:plural(stat.length,'file')}</dd></div>${h.path?`<div class="commit-where"><dt>Worktree</dt><dd><code title="${esc(h.path)}">${esc(h.path)}</code><span class="commit-where-do"><button type="button" class="button ghost small" data-do="copy" data-text="${esc(diff)}">${icon('copy')}Copy diff command</button><a class="button ghost small" href="${cursorFileURL(h.path)}">${icon('external')}Open in Cursor</a></span></dd></div>`:''}</dl>
    <section class="commit-block commit-rules-block"><h3>Rules for your message</h3><p class="hint">${esc(p?.name||'This project')} does not allow AI-written commit messages. Warp Speed commits your words exactly as you write them.</p><ul class="commit-rules" data-rules aria-live="polite"></ul></section>
    <details class="commit-more"><summary>${icon('right')}<span>Show details</span><span class="muted">What Warp Speed changed, checks and the diff. The copy button already includes all of it.</span></summary>
    ${told.length||issue?.prior?.length?`<section class="commit-block"><h3>What Warp Speed changed</h3>${told.map(([from,text])=>`<p><span class="commit-from">${from}</span>${esc(text)}</p>`).join('')}${brief?.checklist?.length?`<ol class="commit-list">${brief.checklist.map(c=>`<li>${esc(c)}</li>`).join('')}</ol>`:''}${issue?.prior?.length?`<p><span class="commit-from">Earlier PRs</span>${issue.prior.map(x=>`#${esc(x.number)} ${esc(x.state)}: ${esc(x.fixed||'')}`).join(' · ')}</p>`:''}</section>`:''}
    ${issue?.gates||notes.length?`<section class="commit-block"><h3>Checks and tests</h3>${issue?.gates?gateChecks(issue,p?.repo||''):''}${notes.length?`<details class="commit-notes"><summary>What the agent recorded while it built and tested · ${notes.length}</summary>${shared?'<p class="hint">These notes cover every issue in this launch.</p>':''}${notes.map(n=>`<p>${esc(n)}</p>`).join('')}</details>`:''}</section>`:''}
    <section class="commit-block"><h3>Diff</h3><div data-diff>${h.path?'<p class="diff-loading"><span class="spinner tiny" aria-hidden="true"></span> Reading the diff…</p>':'<p class="hint">The launch did not say where the work is, so there is no diff to show.</p>'}</div></section>
    </details>
   </div>
   <aside class="commit-composer">
    <h3 class="commit-composer-title">Your commit message</h3>
    ${last?`<div class="commit-last" role="status"><strong>Not committed last time</strong><p>${esc(last.why)}</p><p class="hint">Your message is below. Commit again to go ahead anyway.</p></div>`:''}
    <button type="button" class="button small commit-copy" data-copy-facts title="Copies the issue, branch, what changed, checks, files, the full diff and the rules as plain text">${icon('copy')}<span>Copy everything for the commit message</span></button>
    <label class="sr-only" for="commit-message">Commit message, in your own words</label><textarea id="commit-message" name="commitMessage" class="field commit-text" maxlength="5000" required spellcheck="true" placeholder="Subject line&#10;&#10;What changed and why.">${last?esc(last.run.userCommitMessage):''}</textarea>
    <p class="commit-meter"><span data-subject-count>Subject 0/72</span></p>
    <label class="check-row"><input type="checkbox" name="publish" value="1"><span>Push and open the PR right after the commit</span></label><p class="hint">Leave it off to look at the commit first. Publishing is then one more click.</p>
    <p class="error-text" role="alert" data-form-error></p><footer class="commit-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit" ${!state.capabilities?.issueRecovery||isBusy()?'disabled':''}>${icon('check')}Commit with my message</button></footer>
   </aside></form>`,{kind:'commit-dialog',label:'dialog-title'});
  const form=document.getElementById('issue-commit-form'),text=form.querySelector('#commit-message');
  const paint=()=>{const subject=text.value.split('\n')[0]||'',meter=form.querySelector('[data-subject-count]');meter.textContent=`Subject ${subject.length}/72`;meter.classList.toggle('over',subject.length>72);
   form.querySelector('[data-rules]').innerHTML=commitMessageChecks(text.value).map(c=>`<li class="rule is-${c.state}"><i aria-hidden="true">${c.state==='ok'?'✓':c.state==='bad'?'✕':''}</i><span>${esc(c.label)}</span><span class="sr-only">${c.state==='ok'?'passes':c.state==='bad'?'needs a fix':'not checked yet'}</span></li>`).join('');};
  text.addEventListener('input',paint);paint();text.focus();
  const load=h.path?api('/api/handover/diff',{run:run.id,issue:url}):null;let loaded=load?null:{};load?.then(d=>loaded=d,e=>loaded={error:e.message});
  form.querySelector('[data-copy-facts]').addEventListener('click',async e=>{const b=e.currentTarget,label=b.querySelector('span'),idle='Copy everything for the commit message';
   b.disabled=true;if(!loaded){label.textContent='Reading the diff…';await load.catch(()=>{});}
   const d=loaded.error?null:loaded.diff!=null?loaded:null,gates=[...form.querySelectorAll('.gate-list li')].map(li=>li.textContent.replace(/\s+/g,' ').trim());
   const bundle=commitBundle({number,title:issue?.title,url,summary:d?.summary,branch:d?.branch||h.branch,path:h.path,told,checklist:brief?.checklist,prior:issue?.prior,gates,notes,shared,diff:d,diffError:loaded.error,policy:`${p?.name||'This project'} does not allow AI-written commit messages.`,rules:commitMessageChecks('').map(c=>c.label)});
   try{await copyWorkspaceText(bundle);label.textContent='Copied';toast('Copied everything for the commit message.');}catch{label.textContent=idle;toast('Warp Speed could not reach the clipboard. Try again.');}
   b.disabled=false;setTimeout(()=>{if(b.isConnected)label.textContent=idle;},1800);});
  if(load)load.then(d=>{if(!form.isConnected)return;form.querySelector('[data-diff]').innerHTML=diffView(d);
   const s=form.querySelector('[data-issue-summary]');if(d.summary)s.innerHTML=`${icon('book')}<span>${esc(d.summary)}</span>`;else s.remove();})
   .catch(e=>{if(!form.isConnected)return;form.querySelector('[data-diff]').innerHTML=`<p class="error-text">${esc(e.message)}</p>`;form.querySelector('[data-issue-summary]')?.remove();});
  else form.querySelector('[data-issue-summary]').remove();
 },
 diffAll:t=>{for(const d of modal.querySelectorAll('.diff-file'))d.open=t.dataset.open==='1';},
 tidyDraft:async t=>{
  const box=document.getElementById('publish-body'),note=t.closest('.tidy-row').querySelector('[data-tidy-note]'),undo=t.closest('.tidy-row').querySelector('[data-do="undoTidy"]'),text=box.value.trim();
  if(!text){note.textContent='Write a few rough lines first.';box.focus();return;}
  t.disabled=true;note.textContent='Tidying…';
  try{const r=await api('/api/text/tidy',{text});if(!r.kept){undo.dataset.before=box.value;box.value=r.text;undo.hidden=false;}note.textContent=r.kept?r.reason:'Fixed spelling, grammar and wording. Read it once more before publishing.';}
  catch(e){note.textContent=e.message;}finally{t.disabled=false;}
 },
 undoTidy:t=>{const box=document.getElementById('publish-body');box.value=t.dataset.before||box.value;t.hidden=true;t.closest('.tidy-row').querySelector('[data-tidy-note]').textContent='Back to your draft.';},
 toggleOlderIssueRuns:t=>{const id=t.dataset.key||ui.projectId;olderIssueRuns.has(id)?olderIssueRuns.delete(id):olderIssueRuns.add(id);render();},
 toggleIssueRun:t=>{const id=t.dataset.id,key=t.dataset.first?'closed:'+id:id;expandedIssueRuns.has(key)?expandedIssueRuns.delete(key):expandedIssueRuns.add(key);render();document.querySelector(`[data-do="toggleIssueRun"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});},
batchClear:()=>{ui.batch.ids=new Set();render();},
 hideProjects:()=>{const ids=[...ui.batch.ids];ids.forEach(id=>ui.hiddenProjects.add(id));saveHidden();ui.batch.ids=new Set();render();toast(`Hid ${plural(ids.length,'project')}. Use “hidden” in the toolbar to show ${ids.length===1?'it':'them'} again.`);},
 unhideProjects:()=>{const ids=[...ui.batch.ids].filter(id=>ui.hiddenProjects.has(id));ids.forEach(id=>ui.hiddenProjects.delete(id));saveHidden();ui.batch.ids=new Set();if(!ui.hiddenProjects.size)ui.showHidden=false;render();toast(`${plural(ids.length,'project')} back on the dashboard.`);},
 toggleHidden:()=>{ui.showHidden=!ui.showHidden;render();},
 toggleCost:()=>{ui.showCost=!ui.showCost;render();},
 resumeContributions:t=>{const p=state.projects.find(x=>x.id===t.dataset.id);if(!p)return;
  openModal(`<form id="resume-contributions" class="dialog-form" data-id="${esc(p.id)}"><header class="dialog-head"><span class="dialog-icon">${icon('play')}</span><div><h2 id="dialog-title">Resume contributions for ${esc(p.name)}?</h2><p>Warp Speed can then triage, launch and fill slots here, up to the limit you set. Nothing starts until you run it.</p></div></header>
   <label class="field-label" for="resume-cap">Most open PRs at once</label><input id="resume-cap" class="field cap-field" name="cap" type="number" min="1" max="20" value="${p.contributionLimit||5}" required>
   <p class="hint">${icon('shield')}The repository’s own rules still apply: Warp Speed rechecks its contribution policy before every PR, and a lower live limit wins.</p>
   <p class="error-text" role="alert" data-form-error></p>
   <footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button type="submit" class="button primary">${icon('play')}Resume contributions</button></footer></form>`,{label:'dialog-title'});},
 batchAction:t=>batchDialog(t.dataset.action),
 batchMode:t=>{ui.batch.mode=t.dataset.value;if(ui.batch.mode==='selected'&&!ui.batch.ids.size)state.projects.filter(pickable).forEach(p=>ui.batch.ids.add(p.id));render();},
 batchNext:t=>{ui.batch.next=t.dataset.value==='true';render();},
 toggleBatchRow:t=>{const k=t.dataset.id;expandedBatchRows.has(k)?expandedBatchRows.delete(k):expandedBatchRows.add(k);render();},
 prState:t=>{ui.prState=t.dataset.value;ui.prLimit=30;render();if(ui.prState!=='open')loadHistory();},
 toggleNeedsYou:()=>{ui.prNeedsYou=!ui.prNeedsYou;ui.prQuiet=false;ui.bulkPRs=[];render();},
 toggleQuiet:()=>{ui.prQuiet=!ui.prQuiet;ui.prNeedsYou=false;ui.bulkPRs=[];render();},
 closeQuiet:()=>closeQuietDialog(),
 morePRs:()=>{ui.prLimit+=30;render();},
 bulkMode:t=>{ui.bulkMode=t.dataset.value==='serial'?'serial':'parallel';render();},
 bulkDismiss:()=>{ui.queueSeen=state.prQueue?.id||'';render();},
 queueRetry:async t=>{try{const q=await api('/api/pr-queue',{items:[{prId:t.dataset.pr,command:t.dataset.command}],serial:true,publish:t.dataset.publish==='1',fullAccess:t.dataset.full==='1'});
  const it=q.items.findLast(x=>x.prId===t.dataset.pr);if(it?.status==='skipped')throw new Error(`#${it.number}: ${it.reason}`);toast(`#${it?.number||''} queued.`);await load();}catch(e){toast(e.message,'error');}},
 bulkClear:()=>{ui.bulkPRs=[];render();},
 bulkStart:()=>bulkDialog(),
 bulkStopQueue:async()=>{try{const {stopped}=await api('/api/pr-queue/stop',{});toast(stopped?`${plural(stopped,'waiting PR')} will not start.`:'Nothing was waiting.');await load();}catch(e){toast(e.message,'error');}},
 trackPR:()=>openModal(`<form id="import-form" class="dialog-form"><header class="dialog-head"><span class="dialog-icon">${icon('pr')}</span><div><h2 id="dialog-title">Track a pull request</h2><p>Paste any GitHub PR. Warp Speed reads its checks and reviews with your GitHub sign-in. Read-only.</p></div></header><label class="field-label" for="pr-url">Pull request URL</label><input class="field" type="url" id="pr-url" name="url" required placeholder="https://github.com/owner/repo/pull/123" autofocus><p class="error-text" role="alert" data-form-error></p><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit">${icon('plus')}Track PR</button></footer></form>`,{label:'dialog-title'}),
 focusRun:t=>{ui.activityAgent=t.dataset.id;render();},
 factoryDays:t=>{ui.factoryDays=Number(t.dataset.value)||28;render();},
 moreScored:()=>{ui.factoryScored=(ui.factoryScored||12)+24;render();},
 remoteCheck:()=>{ui.remoteCheck=true;render();},
 benchStart:async t=>{const p=project();if(!p)return;try{await api('/api/factory/benchmark',{project:p.id,cases:Number(t.dataset.cases)||3,...(t.dataset.kind?{kind:t.dataset.kind}:{})});toast('Benchmark started.');}catch(e){toast(e.message,'error');}factoryCache.clear();render();},
 schedAdd:async t=>{const p=project();if(!p)return;const every=ui.schedEvery||'day';
  const cadence=every==='hours'?{every,hours:Number(ui.schedHours||6)}:{every,at:ui.schedAt||'09:00',...(every==='week'?{day:Number(ui.schedDay??1)}:{})};
  try{const s=await api('/api/schedules',{projectId:p.id,kind:ui.schedKind||'status',cadence,publish:ui.schedPublish==='yes',...(ui.schedKind==='review'&&{reviewers:ui.schedReviewers??document.getElementById('sched-reviewers')?.value??'',...(t?.dataset.id&&{id:t.dataset.id})})});ui.schedReviewers=undefined;toast(`${s.label}: ${s.when}.`);await load();}catch(e){toast(e.message,'error');}render();},
 shepherdPause:async t=>{const want=Boolean(t.dataset.paused),q=state.projects.find(x=>x.id===t.dataset.id);
  try{await api('/api/monitor',{pause:t.dataset.id,paused:want});await load();
   if(shepherdPaused(q)!==want)toast('The local server is older than this page and did not change the pause. Restart the server, then try again.','error');
   else toast(`Shepherd ${want?'paused':'resumed'} for ${q?.name||'this project'}.`);}catch(e){toast(e.message,'error');}render();},
 monitorRestart:async()=>{try{await api('/api/monitor',{restart:true});toast('Shepherd restarted: it is reading every open PR again.');await load();}catch(e){toast(e.message,'error');}render();},
 monitorCheck:async t=>{try{await api('/api/monitor',{check:t.dataset.id});toast('Checking.');await load();}catch(e){toast(e.message,'error');}render();},
 nudgeJourney:t=>{const pr=state.prs.find(p=>p.id===t.dataset.id),q=pr&&projectOf(pr);if(q)setProject(q.id);jl.livePr=t.dataset.id;ui.tab='live';receiptUI?.leave();go('workspace');},
 monitorRelease:async t=>{try{await api('/api/monitor',{release:t.dataset.id,check:t.dataset.id});toast('Handed back to Shepherd.');await load();}catch(e){toast(e.message,'error');}render();},
 schedAct:async t=>{const act=t.dataset.act;if(act==='delete'&&ui.schedConfirm!==t.dataset.id){ui.schedConfirm=t.dataset.id;render();return;}ui.schedConfirm='';
  try{await api(`/api/schedules/${encodeURIComponent(t.dataset.id)}/${act}`,{});if(act==='run')toast('Started.');await load();}catch(e){toast(e.message,'error');}render();},
 steerSend:async t=>{const id=t.dataset.run,text=(steerDrafts.get(id)||document.getElementById(`steer-${id}`)?.value||'').trim();if(!text){toast('Write the note first.','error');return;}
  try{const r=await api(`/api/runs/${encodeURIComponent(id)}/note`,{text,now:Boolean(t.dataset.now)});steerDrafts.delete(id);toast(r.cut?'Stopping the current turn to send your note.':'Your note goes to the agent with its next turn.');await load();}catch(e){toast(e.message,'error');}render();},
 memoryForget:async t=>{const p=project();if(!p)return;try{await api(`/api/memory/${encodeURIComponent(p.id)}`,{remove:[t.dataset.id]});}catch(e){toast(e.message,'error');}factoryCache.clear();render();},
 memoryDismiss:async t=>{const p=project();if(!p)return;try{await api(`/api/memory/${encodeURIComponent(p.id)}`,{removeProposals:[Number(t.dataset.i)]});}catch(e){toast(e.message,'error');}factoryCache.clear();render();},
 memoryTidy:async()=>{const p=project();if(!p)return;try{await api(`/api/memory/${encodeURIComponent(p.id)}/tidy`,{});toast('Tidying project memory with a read-only agent turn.');await load();}catch(e){toast(e.message,'error');}factoryCache.clear();render();},
 memoryApply:async t=>{const p=project(),mem=p&&factoryCache.get(`/api/memory/${encodeURIComponent(p.id)}`)?.data,i=Number(t.dataset.i),fix=mem?.proposals?.[i];if(!fix||!mem.anchor)return;
  try{await api('/api/commands',{command:'learn',target:p.id,prIds:[mem.anchor.id],intent:'self-apply',fixes:[fix]});await api(`/api/memory/${encodeURIComponent(p.id)}`,{removeProposals:[i]});toast(`Applying the proposed guidance, anchored on #${mem.anchor.number}.`);await load();}catch(e){toast(e.message,'error');}factoryCache.clear();render();},
 benchStop:async()=>{const p=project();if(!p)return;try{await api('/api/factory/benchmark',{project:p.id,stop:true});}catch(e){toast(e.message,'error');}factoryCache.clear();render();},
 toggleRun:t=>{const id=t.dataset.id;expandedRuns.has(id)?expandedRuns.delete(id):expandedRuns.add(id);render();},
 moreActivity:()=>{ui.activityLimit+=25;render();},
 skillGroup:t=>{ui.skillGroup=t.dataset.value;ui.skillQuery='';ui.skillLimit=150;render();},
 skillDoc:t=>{ui.skillDocId=t.dataset.id;writeRoute();render();window.scrollTo({top:0});loadSkills();},
 showStanding:t=>{
  const s=(state.standing||[]).find(x=>x.id===t.dataset.id);if(!s)return;
  openModal(`<div class="skill-dialog harness-doc"><header class="skill-head">${icon('book')}<h2 id="dialog-title">${esc(s.label)}</h2><span class="skill-src">Standing instructions</span></header><p class="skill-desc">Sent with the run's prompt. The run's permissions still decide what it may post.</p><div class="skill-body md">${markdown(s.text)}</div></div>`,{kind:'wide',label:'dialog-title'});
 },
 harnessDoc:async t=>{
  const {project:pid,id,path}=t.dataset,name=t.querySelector('b')?.textContent||t.textContent.trim();
  const head=(title,sub='')=>`<header class="skill-head">${icon('book')}<h2 id="dialog-title">${esc(title)}</h2>${sub}</header>`;
  openModal(`<div class="skill-dialog harness-doc">${head(name,'<span class="skill-src">Loading…</span>')}</div>`,{kind:'wide',label:'dialog-title'});
  try{
   const d=await api(`/api/harness/doc?project=${encodeURIComponent(pid)}&${id?`id=${encodeURIComponent(id)}`:`path=${encodeURIComponent(path)}`}`);
   const web=/^https:\/\//.test(d.location),src=`<${web?`a href="${esc(d.location)}" target="_blank" rel="noopener noreferrer"`:'span'} class="skill-src" title="${esc(d.location)}">${esc(d.source)}${web?icon('external'):''}</${web?'a':'span'}>`;
   const box=modal.querySelector('.harness-doc');if(!box)return;
   box.innerHTML=`${head(d.title,src)}${d.subtitle&&d.subtitle!==d.title?`<p class="skill-sub">${esc(d.subtitle)}</p>`:''}${d.description?`<p class="skill-desc">${esc(d.description)}</p>`:''}<p class="skill-path"><code>${esc(d.location)}</code></p><div class="skill-body md">${markdown(d.body)}</div>`;
  }catch(e){const box=modal.querySelector('.harness-doc');if(box)box.innerHTML=`${head(name)}<p class="error-text">${esc(e.message)}</p>`;}
 },
 skillBack:()=>{ui.skillDocId='';ui.skillDoc=null;writeRoute();render();},
 moreSkills:()=>{ui.skillLimit+=150;render();},
 copy:async t=>{try{await copyWorkspaceText(t.dataset.text);toast('Copied to clipboard.');}catch{toast('Select the text and copy it manually.');}},
 nativeJourney:()=>window.webkit?.messageHandlers?.warpSpeedJourney?.postMessage({action:'open'}),
 jlMode:t=>{if(t.dataset.mode!==jl.mode)journeyMode(t.dataset.mode,{user:true});},
 askComment:t=>{
  const pr=state.prs.find(p=>p.id===t.dataset.id),ask=pr&&maintainerAsk(pr);
  if(!ask){toast('Nothing to ask on this PR right now.');return;}
  const link=`<a href="${esc(pr.url)}" target="_blank" rel="noopener noreferrer">${esc(pr.repo)} #${pr.number}</a>`;
  openModal(`<form id="ask-form" class="dialog-form" data-id="${esc(pr.id)}" data-key="${esc(ask.key)}" data-close="${ask.close?'1':''}"><header class="dialog-head"><span class="dialog-icon">${icon('message')}</span><div><h2 id="dialog-title">${esc(ask.title)}</h2><p>${ask.close?`Warp Speed posts this comment on ${link} as you, then closes the PR. ${esc(nextAction(pr).detail)}`:`Warp Speed posts this comment on ${link} as you.`} Edit it before posting if you like.</p></div></header><label class="field-label" for="ask-body">Comment</label><textarea class="field ask-body" id="ask-body" name="body" rows="5" maxlength="4000" required>${esc(ask.text)}</textarea><p class="error-text" role="alert" data-form-error></p><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button ${ask.close?'amber':'primary'}" type="submit">${icon('message')}${ask.close?'Comment and close':'Post comment'}</button></footer></form>`,{label:'dialog-title'});
 },
 frPlay:t=>frPlay(t.dataset.id),
 frPick:t=>{clearTimeout(frPlay.t);frShow(t.dataset.id,Number(t.dataset.i));},
 tlPlay:t=>jlTimelinePlay(t.dataset.id),
 tlShot:t=>{const tl=t.closest('.jl-tl');if(tl)shoot(t,tl,'Timeline',`timeline-${tl.dataset.tlId?.match(/\d+$/)?.[0]||'pr'}`);},
 nudgeShot:t=>{const panel=t.closest('.mon-prs');if(panel)shoot(t,panel,'Shepherd','nudge');},
 tableShot:t=>{const table=t.closest('.list-toolbar')?.parentElement;if(table)shoot(t,table,'Table','prs');},
 shareDashboard:async t=>{
  if(sharing)return;sharing=true;const label=t.innerHTML;t.disabled=true;t.innerHTML=`<span class="spinner" aria-hidden="true"></span>Preparing…`;
  try{
   const blob=await capturePage();
   const a=document.createElement('a'),d=new Date(),pad=n=>String(n).padStart(2,'0');
   a.href=URL.createObjectURL(blob);a.download=`warpspeed-dashboard-${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
   toast('Dashboard picture downloaded.');
  }catch(e){toast(e.message||'The dashboard picture could not be made.','error');}
  finally{sharing=false;t.disabled=false;t.innerHTML=label;}
 },
 startReview:async t=>{const p=project();if(!p)return;const urls=reviewLinks(ui.reviewText,p).mine.map(x=>x.url);if(!urls.length)return;t.disabled=true;try{await startCommand({command:'status',target:p.id,reviewTask:'review',prUrls:urls.join(' '),postReviews:reviewMode(p)==='autopilot'},reviewMode(p)==='autopilot'?'Review started. Autopilot posts each review on GitHub.':'Review started. Drafts appear below when the agent finishes.');ui.reviewText='';render();}catch(e){toast(e.message,'error');t.disabled=false;}},
 reviewRequested:async t=>{const p=project();if(!p||!t.dataset.url)return;t.disabled=true;try{await startCommand({command:'status',target:p.id,reviewTask:'review',prUrls:t.dataset.url,postReviews:!t.dataset.manual&&reviewMode(p)==='autopilot'},!t.dataset.manual&&reviewMode(p)==='autopilot'?'Review started. Autopilot posts the review on GitHub.':'Review started. The draft appears below when the agent finishes.');}catch(e){toast(e.message,'error');t.disabled=false;}},
 projectReviews:t=>{const p=project(),on=t.dataset.value==='on';if(p&&on!==reviewsOn(p))void saveProjectReviews(p,on);},
 projectMode:t=>{const p=project(),mode=t.dataset.value;if(p&&mode!==projectMode(p))void saveProjectSettings(p,{mode});},
 reviewMode:t=>{const p=project(),mode=t.dataset.value;if(!p||mode===reviewMode(p))return;
  // Choosing a review mode is the user gesture browsers require before asking to notify.
  if(mode!=='off'){
   const desktop=window.webkit?.messageHandlers?.warpSpeed;
   if(desktop)desktop.postMessage({type:'notificationPermission'});
   else if('Notification' in window&&Notification.permission==='default')Notification.requestPermission().catch(()=>{});
  }
  if(mode!=='autopilot')return setReviewMode(p,mode);
  const waiting=reviewRequestsFor(p).filter(i=>!i.isDraft).length;
  openModal(`<div class="dialog-form"><header class="dialog-head"><span class="dialog-icon">${icon('eye')}</span><div><h2 id="dialog-title">Turn on review Autopilot for ${esc(p.name)}?</h2><p>The agent reviews every PR that asks for your review and posts the result on GitHub as you: an approval only when every approval gate passes, otherwise a comment or a request for changes. It never merges and never approves your own PRs.${waiting?` ${plural(waiting,'PR')} waiting now ${waiting===1?'is':'are'} reviewed first.`:''}</p></div></header><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button type="button" class="button primary" data-do="confirmReviewMode" data-value="autopilot">Turn on Autopilot</button></footer></div>`);},
 policyInfo:t=>{const {label,meaning,evidence,ai}=t.dataset,p=project();
  openModal(`<div class="dialog-form policy-dialog"><header class="dialog-head"><span class="dialog-icon">${icon(ai?'shield':'book')}</span><div><h2 id="dialog-title">${esc(label)}</h2>${meaning?`<p>${esc(meaning)}</p>`:''}</div></header>${evidence?`<p class="field-label">From the ${esc(p?.name||'project')} adapter</p><blockquote class="policy-evidence">${esc(evidence)}</blockquote>`:''}<footer class="dialog-actions"><button type="button" class="button primary" data-do="closeModal">Got it</button></footer></div>`,{label:'dialog-title'});},
 showSkill:async t=>{
  const name=t.dataset.name,p=project();if(!name)return;
  const head=(sub='')=>`<header class="skill-head">${icon('book')}<h2 id="dialog-title">${esc(name)}</h2>${sub}</header>`;
  openModal(`<div class="skill-dialog">${head('<span class="skill-src">Loading…</span>')}</div>`,{kind:'wide',label:'dialog-title'});
  try{
   const s=await api(`/api/skills/${encodeURIComponent(name)}${p?`?project=${encodeURIComponent(p.id)}`:''}`);
   const web=/^https:\/\//.test(s.location),src=`<${web?`a href="${esc(s.location)}" target="_blank" rel="noopener noreferrer"`:'span'} class="skill-src" title="${esc(s.location)}">${esc(s.source)}${web?icon('external'):''}</${web?'a':'span'}>`;
   modal.querySelector('.skill-dialog').innerHTML=`${head(src)}${s.description?`<p class="skill-desc">${esc(s.description)}</p>`:''}${s.policy?.length?policyChips({},s.policy):''}<div class="skill-body md">${markdown(s.body)}</div>`;
  }catch(e){const box=modal.querySelector('.skill-dialog');if(box)box.innerHTML=`${head()}<p class="error-text">${esc(e.message)}</p>`;}
 },
 rjPick:t=>{const key=t.dataset.key,id=t.dataset.id;if(!rjRegistry.has(key))return;rj.sel[key]=id;rjStop(key);reviewDockDismissed.delete(id);if(reviewDockId){reviewDockId=null;document.querySelector('.review-dock')?.remove();}issueDockDismissed.delete(id);if(key.startsWith('issue-')){issueDockId=null;document.querySelector('.issue-dock')?.remove();ui.focus=null;writeRoute(true);}
  const root=document.querySelector(`[data-rj="${key}"]`);if(!root)return;
  rjMarkChips(root,key);
  const e=rjEntry(key);if(e)root.querySelector('.jl-stage').dataset.tone=e.tone;
  if(t.dataset.scroll)root.scrollIntoView({behavior:reducedMotion()?'auto':'smooth',block:'center'});
  rjApply(root);const last=e&&e.frames.length-1;if(e&&key.startsWith('issue-'))ijDockAt(key,e,last);},
 rjMatrix:t=>rjMatrixDrawer(t.dataset.key),
 harnessMore:t=>{const box=t.closest('.rj-harness,.harness-box');if(!box)return;const open=box.classList.toggle('open');t.setAttribute('aria-expanded',String(open));},
 rjPlay:t=>{const key=t.dataset.key;if(rj.play[key]){rjStop(key);const root=document.querySelector(`[data-rj="${key}"]`);if(root)rjApply(root);}else rjReplayLast(key,Infinity);},
 rjReplay:t=>{document.activeElement?.blur();rjReplayLast(t.dataset.key,Math.max(1,Number(t.dataset.n)||1));},
 // A clicked station moves the pointer there and plays on from it; a station this review never reached stays put.
 rjStationGo:t=>{const key=t.dataset.key,e=rjEntry(key),root=document.querySelector(`[data-rj="${key}"]`);if(!e||!root)return;
  const station=Number(t.dataset.station),at=e.frames.findIndex(f=>f[0]===station);
  if(at<0){jlPing(root,station);return;}
  const now=[...root.querySelectorAll('.jl-station')].findIndex(el=>el.classList.contains('active'));
  rjStart(key,rj.play[key]?.queue||[],{at,from:now<0?null:now});},
 confirmReviewMode:t=>{const p=project();modal.close();if(p)setReviewMode(p,t.dataset.value);},
 toggleReviewRun:t=>{const key=t.dataset.id;expandedIssueRuns.has(key)?expandedIssueRuns.delete(key):expandedIssueRuns.add(key);render();},
 editReview:t=>{const id=t.dataset.id,at=id.lastIndexOf(':'),run=id.slice(0,at),number=id.slice(at+1),key=`rc-${run}-${number}`;expandedIssueRuns.delete(t.dataset.id);expandedIssueRuns.add(t.dataset.id);detailsState.set(key,true);render();
  const ta=document.getElementById(key);ta?.closest('.issue-run-expanded')?.scrollIntoView({block:'center',behavior:'smooth'});ta?.focus();},
 tlRounds:t=>{const id=t.dataset.id;if(tlAllRounds.has(id))tlAllRounds.delete(id);else tlAllRounds.add(id);journeyRerender();},
 tlGame:()=>{if(!gameOn()&&!window.warpspeedCat?.playable){toast('The game is not loaded yet. Stop the Warp Speed server and start it again, then reload.','error');return;}tlGame=!gameOn();try{localStorage.setItem('warpspeed.cat.game',tlGame?'1':'');}catch{}markGame();journeyRerender();},
 catMenu:()=>{catMenu=!catMenu;journeyRerender();},
 catNap:()=>{window.warpspeedCat?.menuDo?.('nap');journeyRerender();},
 catMenuDo:t=>{window.warpspeedCat?.menuDo?.(t.dataset.catDo);catMenu=false;journeyRerender();},
 tlByRound:t=>{tlByRound=t.dataset.value==='rounds';if(!tlByRound&&tlGame){tlGame=false;try{localStorage.setItem('warpspeed.cat.game','');}catch{}markGame();}try{localStorage.setItem('warpspeed.tlByRound',tlByRound?'1':'');}catch{}journeyRerender();},
 tlSpan:t=>{const id=t.closest('[data-tl-for]')?.dataset.tlFor;if(id){rgScroll.delete(id);tlView.set(id,{span:Number(t.dataset.value)*36e5,follow:true});journeyRerender();}},
 followLive:t=>{jl.livePr=t.dataset.id;ui.tab='live';receiptUI?.leave();writeRoute(true);render();document.getElementById('tab-live')?.focus();},
 // The journey mounts after the tab renders, so the replay from the first station starts once its stage is there.
 followJourney:t=>{actions.followLive(t);const play=n=>document.querySelector('#journey-live .jl-stage.mode-live')?journeyApply(true,{from:0}):n&&setTimeout(()=>play(n-1),100);setTimeout(()=>play(20),0);},
 dismissIssueDock:t=>{issueDockDismissed.add(t.dataset.id);render();},
 ijStart:t=>{const p=project();if(!p)return;issueSelections.set(p.id,[t.dataset.url]);actions.launchIssues(t.dataset.url?{dataset:{}}:t);},
 launchGood:t=>{const p=project();if(!p)return;const want=t?.dataset?.urls||'',good=launchPick(goodToLaunch(p).good,want);if(!good.length)return;
  const fresh=good.filter(i=>!i.plan).length;
  openModal(`<form id="launch-good-form" class="dialog-form" data-urls="${esc(want)}"><header class="dialog-head"><span class="dialog-icon">${icon('rocket')}</span><div><h2 id="dialog-title">Launch ${good.length===1?`#${esc(good[0].number)}`:plural(good.length,'issue')}</h2><p>Warp Speed reads each issue on GitHub once more, then implements and validates it within the project’s limits.</p></div></header><section class="dialog-section"><ol class="picked-list">${good.map(i=>`<li><span class="num">#${esc(i.number)}</span><span class="title" title="${esc(i.title||i.url)}">${esc(i.title||i.url)}</span></li>`).join('')}</ol></section><section class="dialog-section"><h3>Options</h3>${fresh?pauseRow(false):keepGoing()}${fresh&&fresh<good.length?`<p class="hint">The ${plural(good.length-fresh,'issue')} already researched keep going either way.</p>`:''}</section>${agentLine()}<p class="error-text" role="alert" data-form-error></p><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button primary" type="submit" ${good.some(i=>issueBlocker(p.repo,i.url))?'disabled':''}>${icon('rocket')}Run Launch</button></footer></form>`,{label:'dialog-title'});},
 ijShowBrief:t=>{const run=state.runs.find(r=>r.id===t.dataset.run),i=(run?.issueShortlist?.issues||[]).find(x=>String(x.number)===String(t.dataset.num));if(!run||!i)return;
  const bare=x=>String(x).replace(/^\s*(?:\d+[.)]|[-*•])\s+/,''),b=i.brief||{},blocked=i.status==='blocked',why=t.dataset.why||'',stop=launchStop(why,i.number);
  openModal(`<div class="dialog-form brief-dialog"><header class="dialog-head"><span class="dialog-icon">${icon('book')}</span><div><h2 id="dialog-title"><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">#${esc(i.number)}</a> ${esc(i.title)}</h2><p>Research brief · ${esc(exactTime(run.finishedAt||run.startedAt))}</p></div></header>
   <div class="brief-body">${why?`<section class="brief-stop ${stop.claim?'claim':''}"><h3>${esc(stop.caption)}</h3><p>${esc(stop.text)}</p>${stop.claim?`<p class="hint">${esc(why)}</p><a class="button primary small" href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${icon('message')}Claim on GitHub</a>`:''}</section>`:''}${!b.explain&&!b.checklist?.length&&i.reason?`<p class="muted">${esc(i.reason)}</p>`:''}${b.explain?`<p>${esc(b.explain)}</p>`:''}${b.checklist?.length?`<h3>Checklist</h3><ol>${b.checklist.map(c=>`<li>${esc(bare(c))}</li>`).join('')}</ol>`:''}${b.questions?.length?`<h3>Needs a maintainer decision</h3><ul>${b.questions.map(q=>`<li>${esc(bare(q))}</li>`).join('')}</ul>`:''}${!b.explain&&!b.checklist?.length&&!i.reason?'<p class="muted">This run recorded no brief.</p>':''}</div>
   <footer class="dialog-actions"><button type="button" class="button ghost" data-do="dropIssue" data-url="${esc(i.url)}" data-num="${esc(i.number)}">${icon('x')}Drop</button><button type="button" class="button ghost" data-do="closeModal">Close</button>${blocked?'':`<button type="button" class="button primary" data-do="launchIssues" data-plan="${esc(run.id)}" data-url="${esc(i.url)}">${icon('rocket')}Move forward</button>`}</footer></div>`,{label:'dialog-title'});},
 dropIssue:t=>{const url=t.dataset.url,num=t.dataset.num;
  openModal(`<div class="dialog-form"><header class="dialog-head"><span class="dialog-icon">${icon('x')}</span><div><h2 id="dialog-title">Drop #${esc(num)}?</h2><p>It leaves the Research tab, and later triage skips it. Its runs and brief stay in the history. Nothing on GitHub changes: no comment, label or assignment.</p></div></header><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button type="button" class="button primary" data-do="confirmDropIssue" data-url="${esc(url)}" data-num="${esc(num)}">${icon('x')}Drop #${esc(num)}</button></footer></div>`,{label:'dialog-title'});},
 confirmDropIssue:async t=>{const p=project();if(!p)return;t.disabled=true;
  try{await api('/api/issues/drop',{project:p.id,issue:t.dataset.url});modal.close();document.querySelector('.issue-dock')?.remove();issueDockId=null;await load();toast(`Dropped #${t.dataset.num}.`);}
  catch(e){toast(e.message,'error');t.disabled=false;}},
 toggleDetails:t=>{const k=t.dataset.key;detailsState.set(k,!isOpen(k));render();},
 dismissReviewDock:t=>{reviewDockDismissed.add(t.dataset.id);render();},
 toggleIssuePick:()=>{const p=project();if(!p)return;const open=!issuePickOpen(p);try{localStorage.setItem('warpspeed-issue-pick',open?'open':'closed');}catch{}if(!open)issuePicks.delete(p.id);render();(open?document.querySelector('#issue-pick-form .field'):document.querySelector('.issue-pick-open'))?.focus();},
 toggleReviewLink:()=>{const open=!reviewLinkOpen();try{localStorage.setItem('warpspeed-review-link',open?'open':'closed');}catch{}if(!open)ui.reviewText='';render();
  if(open)document.getElementById('review-text')?.focus();else document.querySelector('.review-link-open')?.focus();},
 toggleReviewRounds:t=>{const url=t.dataset.id;reviewRoundsOpen.has(url)?reviewRoundsOpen.delete(url):reviewRoundsOpen.add(url);render();},
 toggleOlderReviewRuns:()=>{const key='review:'+project()?.id;olderIssueRuns.has(key)?olderIssueRuns.delete(key):olderIssueRuns.add(key);render();},
 postReview:async t=>{
  const run=state.runs.find(r=>r.id===t.dataset.run),x=run?.reviewResults?.reviews?.find(v=>String(v.number)===t.dataset.number);if(!x)return;
  const anyway=t.dataset.anyway==='1',ev=anyway?'APPROVE':REVIEW_EVENT[t.dataset.event]?t.dataset.event:'COMMENT',E=REVIEW_EVENT[ev],key=`rc-${run.id}-${x.number}${anyway?'-anyway':''}`;
  let body=reviewEdits.get(key);
  if(body==null&&anyway){t.disabled=true;let live={};try{const {pr}=await api(`/api/reviews/gates?url=${encodeURIComponent(x.url)}`);if(pr?.headRefOid&&x.head&&pr.headRefOid.startsWith(x.head.slice(0,7)))live=watchReport({...pr,url:x.url});}catch{}t.disabled=false;body=approveAnywayText(x,live);}
  body??=reviewDraft(x);
  openModal(`<form id="review-form" class="dialog-form" data-run="${esc(run.id)}" data-url="${esc(x.url)}" data-event="${esc(ev)}" data-key="${esc(key)}"><header class="dialog-head"><span class="dialog-icon">${icon(E.icon)}</span><div><h2 id="dialog-title">${E.title} #${x.number}${anyway?' anyway':''}</h2><p>Warp Speed ${E.does} <a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">#${x.number}</a> as you${anyway?', past the gate the review held approval on. The text names what must still be green before merge':E.after||''}. It first rereads the PR and refuses if the head changed since the review, then confirms what GitHub recorded.</p></div></header><label class="field-label" for="review-body">Comment</label><textarea class="field ask-body" id="review-body" name="body" rows="8" maxlength="8000" required>${esc(body)}</textarea>${reviewInlineFields(x)}${reviewMissed(x,reviewAllText(body,x))}<div data-clash>${reviewClash(x,ev,reviewAllText(body,x))}</div><p class="error-text" role="alert" data-form-error></p><footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button class="button ${ev==='APPROVE'?'green':ev==='REQUEST_CHANGES'?'amber':'primary'}" type="submit">${icon(E.icon)}${E.button}</button></footer></form>`,{label:'dialog-title'});
  const ta=modal.querySelector('#review-body'),form=modal.querySelector('#review-form');
  form?.addEventListener('input',e=>{if(e.target.name==='acknowledged')return;const all=reviewAllText(ta.value,x,inlineEdits(form,x)),old=modal.querySelector('.review-missed:not(.review-clash)'),html=reviewMissed(x,all);if(old)old.outerHTML=html||'<div class="review-missed" hidden></div>';else if(html)(modal.querySelector('.review-inline-edit')||ta).insertAdjacentHTML('afterend',html);
   const box=modal.querySelector('[data-clash]'),was=box?.querySelector('input')?.checked;if(box){box.innerHTML=reviewClash(x,ev,all);const c=box.querySelector('input');if(c&&was)c.checked=true;}});
 },
 copyReview:async t=>{const run=state.runs.find(r=>r.id===t.dataset.run),x=run?.reviewResults?.reviews?.find(v=>String(v.number)===t.dataset.number);if(!x)return;try{await copyWorkspaceText(document.getElementById(`rc-${run.id}-${x.number}`)?.value||x.comment);toast('Review copied.');}catch{toast('Select the review text and copy it.','error');}},
 explainFailure:t=>{
  const pr=state.prs.find(p=>p.id===t.dataset.id);if(!pr)return;
  let x=null;openModal(explainView(pr,null),{kind:'wide',label:'dialog-title',render:()=>explainView(pr,x)});
  api(`/api/prs/${pr.id}/explain`).then(r=>{x=r;refreshModal();}).catch(e=>{x={error:e.message||'GitHub could not be reached.'};refreshModal();});
 },
 retryRepair:t=>{
  // From a journey the dialog opens in place: the journey is where its run shows, so the tab stays.
  if(t.closest('.jl-ask')){const pr=state.prs.find(p=>p.id===t.dataset.id),p=pr&&projectOf(pr);if(!p)return;setProject(p.id);ui.selectedPRs=[pr.id];}
  else actions.workOnPR(t);
  if(!ui.selectedPRs.includes(t.dataset.id))return;
  // A PR no run has touched yet takes its permissions from your last run on the same repository, so a first Repair on a
  // new PR can push like the ones before it.
  const pr=state.prs.find(p=>p.id===t.dataset.id),last=pr&&(runsForPR(pr).find(r=>r.kind==='command'&&r.status!=='running'&&r.permissions)||state.runs.find(r=>r.kind==='command'&&r.permissions&&['goal','repair','launch'].includes(r.action)&&(r.prIds||[]).some(id=>state.prs.find(x=>x.id===id)?.repo===pr.repo))),lastText=`${pr?.agentNext?.reason||''} ${last?.error||''}`;
  const sandboxed=/sandbox/i.test(lastText)&&!last?.permissions?.fullAccess;
  actionDialog('repair',sandboxed?{publish:Boolean(last?.permissions?.publish),fullAccess:true,sandboxNote:'Full access is on because the last Repair was blocked without it.'}:{publish:Boolean(last?.permissions?.publish)});
 },
 requestReview:t=>requestReviewDialog(t.dataset.id),
 rerunGate:t=>{const pr=state.prs.find(p=>p.id===t.dataset.id);if(!pr)return;const n=nextAction(pr);
  openModal(`<div class="dialog-head"><span class="dialog-icon">${icon('refresh')}</span><div><h2 id="dialog-title">${esc(n.label)} on #${esc(pr.number)}?</h2><p>${esc(n.detail)}</p></div></div>
  <p class="hint">Warp Speed rechecks the gate on GitHub first and reruns only the failed jobs of a run that crashed on this head. Nothing is pushed, posted or approved.</p>
  <p class="error-text" role="alert" data-form-error></p>
  <footer class="dialog-actions"><button type="button" class="button ghost" data-do="closeModal">Cancel</button><button type="button" class="button primary" data-do="confirmRerunGate" data-id="${esc(pr.id)}">${icon('refresh')}Rerun failed jobs</button></footer>`,{label:'dialog-title'});},
 confirmRerunGate:async t=>{const id=t.dataset.id,err=document.querySelector('[data-form-error]');t.disabled=true;
  try{const {pr:fresh,readiness}=await api(`/api/prs/${id}/rerun-gate`,{});const i=state.prs.findIndex(p=>p.id===id);if(i>=0)state.prs[i]=fresh;readinessCache.set(id,readiness);modal.close();render();toast(`Rerunning the failed gate jobs on #${fresh.number}.`,'success');}
  catch(e){t.disabled=false;if(err)err.textContent=e.message;}},
 openRequestReview:t=>{const id=t.dataset.id,pr=state.prs.find(p=>p.id===id);if(readinessCache.get(id)?.rows&&readinessCache.get(id).head===pr?.headRefOid){requestReviewDialog(id);return;}
  t.disabled=true;Promise.resolve(loadReadiness(id)).then(()=>{t.disabled=false;if(readinessCache.get(id)?.rows)requestReviewDialog(id);else toast(readinessCache.get(id)?.failed||'Could not read reviewers for this PR.');});},
 decidePR:async t=>{const pr=state.prs.find(x=>x.id===t.dataset.id),p=pr&&projectOf(pr);if(!p)return;t.disabled=true;
  try{await startCommand({command:'status',intent:'decide',target:p.id,prIds:[pr.id]},'Deciding. Warp Speed reads the PR\'s history and proposes one next move; nothing is posted.');refreshModal();}catch(e){toast(e.message,'error');t.disabled=false;}},
 decisionHandoff:async t=>{const id=t.dataset.id,pr=state.prs.find(x=>x.id===id),d=pr&&latestDecision(pr)?.decision;if(!d)return;
  if(!readinessCache.get(id)?.rows){t.disabled=true;await loadReadiness(id).catch(()=>{});}
  if(!readinessCache.get(id)?.rows){toast('Readiness could not be read, so the review request cannot be prepared.','error');return;}
  requestReviewDialog(id,d);},
 nudgePost:async t=>{
  const id=t.dataset.id,comment=String(document.getElementById(`mon-draft-${id}`)?.value||'').trim();if(!comment)return toast('Write a comment to post.');
  t.disabled=true;
  try{const {pr:fresh}=await api(`/api/prs/${id}/request-review`,{comment,commentOnly:true,nudge:true});const i=state.prs.findIndex(p=>p.id===id);if(i>=0)state.prs[i]=fresh;const e=state.monitor?.prs?.[id];if(e){delete e.pingDraft;(e.pings||=[]).push({at:new Date().toISOString(),url:fresh.url,text:comment,by:'you'});}render();toast(`Your comment is posted on #${fresh.number}.`);}
  catch(err){t.disabled=false;toast(err.message);}
 },
 confirmRequestReview:async t=>{
  const id=t.dataset.id,f=document.getElementById('request-review-form'),err=document.querySelector('[data-form-error]');if(!f)return;
  const reviewers=[...f.querySelectorAll('input[name="reviewer"]:checked')].map(i=>i.value).concat(String(f.elements.extra.value||'').split(/[\s,]+/).filter(Boolean));
  const commentOnly=Boolean(t.dataset.commentOnly),comment=commentOnly||f.elements.post.checked?String(f.elements.comment.value||''):'';
  const only=f.querySelector('[data-comment-only]');
  t.disabled=true;if(err)err.textContent='';
  try{const {pr:fresh,readiness}=await api(`/api/prs/${id}/request-review`,{reviewers,comment,commentOnly});const i=state.prs.findIndex(p=>p.id===id);if(i>=0)state.prs[i]=fresh;readinessCache.set(id,readiness);render();toast(commentOnly?`Comment posted on #${fresh.number}.`:`Review requested on #${fresh.number}.`);prDetail(id);}
  // A refused reviewer request still leaves the comment worth posting on its own.
  catch(e){
   const pr=state.prs.find(p=>p.id===id),denied=e.data?.noReviewRights;
   if(denied&&pr)noReviewRights.add(pr.repo.toLowerCase());
   t.disabled=Boolean(denied&&!commentOnly);if(err)err.textContent=e.message;
   if(only&&!commentOnly&&(denied||String(f.elements.comment.value||'').trim())){only.hidden=false;if(denied)only.classList.replace('ghost','primary');}
  }
 },
 jlLivePick:t=>{if(t.dataset.id===jl.livePr){journeyRerender();return;}jl.livePr=t.dataset.id;ui.focus=null;writeRoute(true);journeyRerender();},
 jlToggle:()=>{jl.playing=!jl.playing;if(jl.playing&&jl.step===journeyScenes[jl.mode].length-1)journeyMode(jl.mode);else{journeyApply(false);journeySchedule();}},
 jlNext:()=>{const last=jl.step===journeyScenes[jl.mode].length-1;if(last)journeyMode(jl.mode);else journeyGo(jl.step+1);},
 jlBack:()=>journeyGo(jl.step-1),
 jlJump:t=>journeyGo(Number(t.dataset.step)),
 theme:()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'),
 themeChoice:t=>setTheme(t.dataset.value),
 style:()=>styleMenu.toggle(),
 // While it films, the button stops it; otherwise it asks what to film.
 pageRecord:()=>filming.busy||filming.recording?pageRecord?.stop():recordMenu.toggle(),
 styleChoice:t=>setStyle(t.dataset.value),
 music:()=>{if(music.waiting)music.gesture();else music.toggle();},
 agentChoice:t=>{if(t.dataset.value!==selectedAgent())saveAgent({agent:t.dataset.value});},
 useCodex:async()=>{
  const f=document.getElementById('action-form');if(!f)return;
  const prefs={publish:f.elements.publish?.checked,markReady:f.elements.markReady?.checked,merge:f.elements.merge?.checked,fullAccess:f.elements.fullAccess?.checked,workspace:f.elements.workspace?.value||'',direction:f.elements.direction?.value||'',standing:f.elements.standing?.value};
  await saveAgent({agent:'codex'});if(selectedAgent()==='codex')actionDialog(f.dataset.action,prefs);
 },
 tidyRun:async()=>{const t=ui.tidy||{},repos=(t.plans||[]).filter(p=>tidyCount(p)&&!p.busy&&!p.error).map(p=>p.repo);
  if(!t.confirming){ui.tidy={...t,confirming:true};render();return;}
  ui.tidy={...t,busy:true,confirming:false};render();
  try{const r=await api('/api/tidy',{repos}),done=r.results.reduce((n,x)=>n+x.done.length,0),failed=r.results.flatMap(x=>x.failed);
   ui.tidy={plans:r.plans};ui.cleanup=null;
   toast(failed.length?`Moved ${plural(done,'folder')}. ${plural(failed.length,'folder')} could not move: ${failed[0].error}`:`Moved ${plural(done,'folder')}. Every project now lives in its own folder.`,failed.length?'error':'');}
  catch(e){ui.tidy={...t,busy:false,confirming:false};toast(e.message,'error');}
  render();},
 cleanupScan:async(_,{pickNone=false}={})=>{ui.cleanup={...ui.cleanup,busy:'scan'};render();
  try{const r=await api('/api/cleanup');ui.cleanup={...r,picked:new Set(pickNone?[]:r.offers.filter(o=>!o.keep).map(o=>o.path))};diskAsked=Date.now();askDisk();}
  catch(e){ui.cleanup={...ui.cleanup,busy:null};toast(e.message,'error');}
  render();},
 diskView:t=>{ui.diskView=t.dataset.view==='breakdown'?'breakdown':'overview';render();document.querySelector(`.disk-tabs [data-view="${ui.diskView}"]`)?.focus({preventScroll:true});},
 diskFree:()=>{const c=ui.cleanup;if(!c?.offers||c.run)return;ui.cleanup={...c,picked:new Set(c.offers.filter(o=>!o.keep).map(o=>o.path)),confirming:false};actions.diskClean();},
 diskRefresh:()=>{ui.disk={...ui.disk,busy:true};render();askDisk(true);},
 diskPick:t=>{const c=ui.cleanup;if(!c?.offers||c.run)return;const paths=t.dataset.paths.split('\n'),p=new Set(c.picked),on=paths.every(x=>p.has(x));for(const x of paths)on?p.delete(x):p.add(x);ui.cleanup={...c,picked:p,confirming:false};render();},
 diskPickAll:t=>{const c=ui.cleanup;if(!c?.offers||c.run)return;ui.cleanup={...c,picked:new Set(t.dataset.on?c.offers.map(o=>o.path):[]),confirming:false};render();},
 diskClean:async()=>{const c=ui.cleanup;if(!c?.offers||c.run)return;const queue=c.offers.filter(o=>c.picked.has(o.path));if(!queue.length)return;
  if(!c.confirming){ui.cleanup={...c,confirming:true};render();return;}
  const run={total:queue.length,done:0,freed:0,failed:[],current:''};ui.cleanup={...c,confirming:false,run};render();
  for(const o of queue){run.current=o.number?`#${o.number}`:o.title;render();
   try{const r=await api('/api/cleanup',{paths:[o.path]});run.freed+=r.freed;run.failed.push(...r.failed);diskForget(r.removed.map(x=>x.path));
    const p=new Set(ui.cleanup.picked);p.delete(o.path);ui.cleanup={...ui.cleanup,offers:r.offers,picked:p,run};}
   catch(e){run.failed.push({path:o.path,error:e.message});}
   run.done++;render();}
  toast(run.failed.length?`Deleted ${plural(run.done-run.failed.length,'folder')} and freed ${sizeText(run.freed)}. ${plural(run.failed.length,'folder')} could not be deleted: ${run.failed[0].error}`:`Deleted ${plural(run.done,'folder')} and freed ${sizeText(run.freed)}.`,run.failed.length?'error':'');
  setTimeout(()=>{if(ui.cleanup?.run===run){ui.cleanup={...ui.cleanup,run:null};render();}},4000);},
 cleanupRun:async()=>{const c=ui.cleanup,paths=c.offers.filter(o=>c.picked.has(o.path)).map(o=>o.path);
  if(!c.confirming){ui.cleanup={...c,confirming:true};render();return;}
  ui.cleanup={...c,busy:'run',confirming:false};render();
  try{const r=await api('/api/cleanup',{paths});ui.cleanup={...c,busy:null,confirming:false,offers:r.offers,picked:new Set([...c.picked].filter(p=>r.offers.some(o=>o.path===p)))};diskForget(r.removed.map(x=>x.path));
   toast(r.failed.length?`Deleted ${plural(r.removed.length,'worktree')} (${sizeText(r.freed)}). ${plural(r.failed.length,'worktree')} could not be deleted: ${r.failed[0].error}`:`Deleted ${plural(r.removed.length,'worktree')} and freed ${sizeText(r.freed)}.`,r.failed.length?'error':'');}
  catch(e){ui.cleanup={...c,busy:null,confirming:false};toast(e.message,'error');}
  render();},
 agentSettings:()=>{modal.close();go('settings');},
 herdrOpen:async t=>{t.disabled=true;try{const r=await api('/api/herdr/open',{});if(!r.ok)toast(r.error,'error');herdrAsked=false;render();}catch(e){toast(e.message,'error');}finally{t.disabled=false;}},
 quotaRefresh:async t=>{t.disabled=true;try{const quota=await api('/api/quota?refresh=1');factoryCache.set('/api/quota',{data:quota,at:Date.now()});await load();render();toast('Quota checked.');}catch(e){toast(e.message,'error');}finally{t.disabled=false;}},
 checkConnection:async t=>{t.disabled=true;try{connections=await api('/api/connections');render();toast('Connections checked.');}catch{toast('Could not reach Warp Speed. Check that the local server is running.','error');}finally{t.disabled=false;}},
 closeModal:()=>modal.close(),
 projectMenu:t=>{
  const id=t.dataset.menu;if(ui.projectMenu===id){closeProjectMenu(true);return;}
  ui.projectMenu=id;render();
  const menu=document.getElementById(id+'-menu');
  (menu?.querySelector('[aria-selected="true"]')||menu?.querySelector('.pick-option'))?.focus();
 },
 pickProject:t=>{const id=ui.projectMenu;ui.projectMenu=null;ui.activityAgent=null;setProject(t.dataset.value);writeRoute();render();document.getElementById(id)?.focus();}
};
document.addEventListener('click',async e=>{
 if(ui.projectMenu&&!e.target.closest('.project-pick'))closeProjectMenu();
 for(const m of document.querySelectorAll('details.row-menu[open]'))if(!m.contains(e.target)||e.target.closest('[role="menuitem"]')){m.open=false;detailsState.set(m.dataset.key,false);}
 const t=e.target.closest('[data-do]');
 if(t&&!t.disabled&&actions[t.dataset.do]){if(t.tagName==='A')e.preventDefault();await actions[t.dataset.do](t,e);return;}
 const stop=e.target.closest('[data-command-stop]');
 if(stop){stop.disabled=true;try{await api(`/api/runs/${stop.dataset.commandStop}/stop`,{});await load();}catch(err){toast(err.message,'error');stop.disabled=false;}}
});

const changes={
 project:t=>{setProject(t.value);writeRoute();render();},
 onboardingRun:t=>{ui.onboardingRunId=t.value;refreshModal();},
 evidencePick:t=>{evidencePick.set(t.id.slice('evidence-'.length),t.value);render();},
 selectAll:t=>{const p=project();if(!p)return;const rows=[...document.querySelectorAll('[data-change="selectPR"]')].map(x=>x.value);ui.selectedPRs=t.checked?[...new Set([...ui.selectedPRs,...rows])]:ui.selectedPRs.filter(id=>!rows.includes(id));render();},
 selfPickAll:t=>{const run=state.runs.find(r=>r.id===t.dataset.run);if(!run)return;selfPicks.set(run.id,new Set(t.checked?selfFindings(run).filter(f=>f.pickable).map(f=>f.i):[]));refreshModal();},
 selfPick:t=>{const set=selfPicks.get(t.dataset.run)||new Set();t.checked?set.add(Number(t.value)):set.delete(Number(t.value));selfPicks.set(t.dataset.run,set);refreshModal();},
 bulkPR:t=>{ui.bulkPRs=t.checked?[...new Set([...ui.bulkPRs,t.value])]:ui.bulkPRs.filter(id=>id!==t.value);render();},
 bulkAll:t=>{const ids=[...document.querySelectorAll('[data-change="bulkPR"]:not(:disabled)')].map(x=>x.value);ui.bulkPRs=t.checked?[...new Set([...ui.bulkPRs,...ids])]:ui.bulkPRs.filter(id=>!ids.includes(id));render();},
 selectPR:t=>{ui.selectedPRs=t.checked?[...new Set([...ui.selectedPRs,t.value])]:ui.selectedPRs.filter(id=>id!==t.value);render();},
 // The whole row ticks its issue; its links, buttons and the box itself keep their own clicks.
 tickLaunch:t=>{const id=project()?.id;if(!id)return;const ticks=launchTicks.get(id)||new Set();t.checked?ticks.add(t.value):ticks.delete(t.value);launchTicks.set(id,ticks);render();},
 pickRetry:t=>{t.checked?retryPicks.add(t.value):retryPicks.delete(t.value);render();},
 pickRetryAll:t=>{for(const id of t.dataset.ids.split(' '))t.checked?retryPicks.add(id):retryPicks.delete(id);render();},
 batchCommand:t=>{ui.batch.command=t.value;ui.batch.publish=false;render();},
 batchProject:t=>{const b=ui.batch;t.checked?b.ids.add(t.value):b.ids.delete(t.value);render();},
 projectSlots:t=>{const p=project();if(p)void saveProjectSettings(p,{cap:Number(t.value)});},
 overnightRange:t=>{ui.overnightRange=t.value;try{localStorage.setItem('warpspeed-overnight-range',t.value);}catch{}render();},
 batchAll:t=>{ui.batch.ids=t.checked?new Set(state.projects.filter(pickable).map(p=>p.id)):new Set();render();},
 batchPublish:t=>{ui.batch.publish=t.checked;},
 mapRadius:t=>{ui.mapRadius=t.checked;render();},
 herdr:async t=>{try{state.settings=await api('/api/settings',{herdr:t.checked});render();toast(t.checked?'New runs open in Herdr.':'New runs no longer open Herdr tabs.');}catch(e){toast(e.message,'error');t.checked=!t.checked;}},
 reducedMotion:async t=>{try{state.settings=await api('/api/settings',{reducedMotion:t.checked});render();}catch(e){toast(e.message,'error');}},
 quotaEnabled:t=>saveQuotaProtection({enabled:t.checked}),
 quotaThreshold:t=>saveQuotaProtection({threshold:Number(t.value)}),
 quotaConserve:t=>saveQuotaProtection({conserve:t.checked}),
 quotaProject:t=>{const ids=new Set(quotaSettings(state.settings).priorityProjects);t.checked?ids.add(t.value):ids.delete(t.value);return saveQuotaProtection({priorityProjects:[...ids]});},
 maxAgents:async t=>{try{state.settings=await api('/api/settings',{maxAgents:Number(t.value)});render();toast(`Warp Speed now runs up to ${maxAgents()} agents at once.`);}catch(e){toast(e.message,'error');t.value=maxAgents();}},
 agentModel:t=>saveAgent({model:t.value}),
 codexEffort:t=>saveAgent({codexEffort:t.value}),
 codexStageModel:t=>saveAgent({codexModels:{[t.id.replace('codex-model-','')]:t.value}}),
 stageModel:async t=>{const stage=t.id.replace('stage-model-',''),name=stage[0].toUpperCase()+stage.slice(1);
  try{await api('/api/factory/routing',{stage,cursorModel:t.value});factoryCache.delete('/api/factory');toast(`${name} now starts on ${t.value?modelLabel(t.value):'the agent model'}. New runs only.`);}catch(e){toast(e.message,'error');}render();},
 schedPick:t=>{const key={'sched-kind':'schedKind','sched-every':'schedEvery','sched-day':'schedDay','sched-publish':'schedPublish'}[t.id];if(key){ui[key]=t.value;render();}},
 testKeys:async t=>{try{state.settings=await api('/api/settings',{testKeys:t.value});render();toast(t.value==='keychain'?'Testing runs now read their keys from the Keychain.':'Testing runs now read their keys from the environment.');}catch(e){toast(e.message,'error');}},
 standingPick:t=>{const s=(state.standing||[]).find(x=>x.id===t.value),box=t.closest('section')?.querySelector('.standing-preview');if(!box)return;box.hidden=!s;box.querySelector('.brief-body').textContent=s?.text||'';}
};
document.addEventListener('change',e=>{
 const fn=changes[e.target.dataset?.change];if(fn){fn(e.target);return;}
 const form=e.target.closest('#action-form');
 if(form&&e.target.name==='publish')for(const dependent of [form.elements.merge,form.elements.markReady]){if(dependent){dependent.disabled=!e.target.checked;if(!e.target.checked)dependent.checked=false;dependent.closest('.switch-row').classList.toggle('is-disabled',!e.target.checked);}}
});
document.addEventListener('input',e=>{
 if(e.target.dataset?.reviewEdit!==undefined){reviewEdits.set(e.target.id,e.target.value);return;}
 if(e.target.dataset?.steer){steerDrafts.set(e.target.dataset.steer,e.target.value);return;}
 const key=e.target.dataset?.input;if(!key)return;
 ui[key]=e.target.value;
 if(key==='prQuery')ui.prLimit=30;
 if(key==='reviewText'){refreshReviewForm();return;}
 if(key!=='onboardingRepository')render();
});
document.addEventListener('keydown',e=>{
 const pick=ui.projectMenu&&e.target.closest?.('.project-pick');
 if(pick){
  const items=[...pick.querySelectorAll('.pick-option')],i=items.indexOf(document.activeElement);
  if(e.key==='Escape'||e.key==='Tab'){if(e.key==='Escape')e.preventDefault();closeProjectMenu(e.key==='Escape');return;}
  const to={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key];
  if(to!=null&&items.length){e.preventDefault();items[(to+items.length)%items.length].focus();return;}
 }
 if(e.key==='/'&&!e.target.closest('input,textarea,select')&&!modal.open){const s=app.querySelector('.search input');if(s){e.preventDefault();s.focus();}}
 const tab=e.target.closest?.('[role="tab"][data-do="tab"]');
 if(tab&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const keys=[...tab.parentElement.querySelectorAll('[data-do="tab"]')].map(b=>b.dataset.value),i=keys.indexOf(ui.tab);ui.tab=e.key==='Home'?keys[0]:e.key==='End'?keys.at(-1):keys[(i+(e.key==='ArrowRight'?1:keys.length-1))%keys.length];writeRoute(true);render();document.getElementById('tab-'+ui.tab)?.focus({preventScroll:true});}
});

async function submitForm(form,work){
 const button=form.querySelector('[type="submit"]'),error=form.querySelector('[data-form-error]');
 if(button)button.disabled=true;if(error)error.textContent='';
 try{await work();}catch(err){if(error&&modal.contains(form))error.textContent=err.message;else toast(err.message,'error');if(button)button.disabled=false;}
}
const submits={
 'action-form':form=>submitForm(form,async()=>{
  const p=project(),data=new FormData(form),loop=form.dataset.action==='repair'&&ui.selectedPRs.length>0,action=loop?'goal':form.dataset.action;
  const payload=action==='explain'?{command:'status',intent:'explain',target:p.id,prIds:ui.selectedPRs}
   :action==='evidence'?{command:'repair',intent:'evidence',target:p.id,prIds:ui.selectedPRs,prUrls:'',publish:data.has('publish'),fullAccess:data.has('fullAccess'),workspace:data.get('workspace')||''}:{command:action,target:p.id,prIds:ui.selectedPRs,prUrls:'',publish:loop||data.has('publish'),merge:data.has('merge'),markReady:data.has('markReady'),fullAccess:data.has('fullAccess'),workspace:data.get('workspace')||'',next:true};
  const direction=String(data.get('direction')||'').trim();if(direction)payload.direction=direction;
  if(data.has('standing'))payload.standing=data.get('standing');
  if(loop&&ui.selectedPRs.length>1){
   const started=[],failed=[];
   for(const id of ui.selectedPRs){const n=state.prs.find(p=>p.id===id)?.number;try{const run=await api('/api/commands',{...payload,prIds:[id]});state.runs=[run,...state.runs];started.push(n);}catch(e){failed.push(`#${n}: ${e.message}`);}}
   await load();
   if(!started.length)throw new Error(failed.join(' '));
   toast(`Repair started for ${started.map(n=>'#'+n).join(', ')}.${failed.length?` Not started: ${failed.join(' ')}`:''}`,failed.length?'error':undefined);
  }else await startCommand(payload,`${ACTIONS[action].label} started for ${plural(ui.selectedPRs.length,'PR')}.`);
  ui.selectedPRs=[];modal.close();render();if(ui.tab!=='live')window.scrollTo({top:0,behavior:reducedMotion()?'auto':'smooth'});
 }),
 'triage-delete-form':form=>submitForm(form,async()=>{const ids=form.dataset.ids.split(' ').filter(Boolean),{deleted}=await api('/api/runs/delete',{ids});modal.close();ids.forEach(id=>retryPicks.delete(id));toast(deleted>1?`Deleted ${deleted} runs.`:'Deleted the run.');await load();}),
 'issue-pick-form':async form=>{
  const p=project();if(!p)return;const query=form.elements.issue.value.trim(),pick={query,loading:true};issuePicks.set(p.id,pick);render();
  try{pick.issue=await api('/api/issues/lookup',{project:p.id,issue:query});}catch(e){pick.error=e.message;}
  pick.loading=false;render();
 },
 'launch-good-form':form=>submitForm(form,async()=>{
  const p=project(),good=launchPick(goodToLaunch(p).good,form.dataset.urls);if(!good.length)throw new Error('Nothing is good to launch any more.');
  good.forEach(i=>issueChecks.delete(i.url));await recheckIssues(p,good);
  const go=good.filter(i=>!issueCheck(i.url)?.taken),gone=good.filter(i=>issueCheck(i.url)?.taken);
  if(!go.length)throw new Error(`GitHub shows ${gone.map(i=>`#${i.number} ${issueCheck(i.url).taken}`).join('; ')}.`);
  const publish=true,research=pausesAfterResearch(form),fresh=go.filter(i=>!i.plan).map(i=>i.url),started=[];
  for(const i of go.filter(i=>i.plan))started.push(await startCommand({command:'launch',target:p.id,issueTask:'implement',issueUrls:[i.url],publish,planRunId:i.plan},`Launch started for #${i.number}.`));
  if(fresh.length)started.push(await startCommand(research?{command:'status',target:p.id,issueTask:'assess',issueUrls:fresh}:{command:'launch',target:p.id,issueTask:'implement',issueUrls:fresh,publish},research?'Researching. Warp Speed pauses with a brief and checklist for you.':'Launch started. Follow it in Research.'));
  started.forEach(r=>r&&expandedIssueRuns.add(r.id));modal.close();
  if(gone.length)toast(`Not launched: ${gone.map(i=>`#${i.number} (${issueCheck(i.url).taken})`).join(', ')}.`,'error');
  ui.tab='issues';writeRoute(true);render();
 }),
 'issue-launch-form':form=>submitForm(form,async()=>{
  const p=project(),picked=form.dataset.url,urls=picked?[picked]:(issueSelections.get(p.id)||[]).filter(u=>pickableIssues(p).some(i=>i.url===u));
  if(!urls.length)throw new Error('Select an available issue first.');
  const research=!form.dataset.plan&&pausesAfterResearch(form)||!picked&&urls.some(u=>researchableIssues(p).some(i=>i.url===u));
  const comment=Boolean(form.elements.claim?.checked),assign=Boolean(form.elements.assign?.checked);
  if(comment||assign){const n=Number(form.dataset.number);await api('/api/issues/claim',{project:p.id,number:n,body:form.elements.claimText?.value||'',comment,assign});
   toast(assign&&comment?`Claim comment posted on #${n}; it is assigned to you once its PR lands.`:assign?`#${n} is assigned to you once its PR lands.`:`Claim comment posted on #${n}.`);}
  const run=research?await startCommand({command:'status',target:p.id,issueTask:'assess',issueUrls:urls},'Researching. Warp Speed pauses with a brief and checklist for you.'):await startCommand({command:'launch',target:p.id,issueTask:'implement',issueUrls:urls,publish:true,...(form.dataset.plan?{planRunId:form.dataset.plan}:{})},'Launch started. Follow it below or in Activity.');
  // Starting work hands the issue from Triage to Research.
  expandedIssueRuns.add(run.id);if(picked)issuePicks.delete(p.id);else issueSelections.set(p.id,[]);modal.close();
  if(ui.tab!=='issues'){ui.tab='issues';writeRoute(true);}render();
 }),
 'issue-publish-form':form=>submitForm(form,async()=>{const d=new FormData(form),prBody=String(d.get('prBody')||'').trim();if(form.dataset.own==='true'&&!prBody)throw new Error('Write the PR description yourself first.');const run=await startCommand({target:ui.projectId,resumeRunId:form.dataset.run,...(prBody&&{prBody})},'Resuming your contribution.');expandedIssueRuns.add(run.id);modal.close();render();}),
 'issue-commit-form':form=>submitForm(form,async()=>{const d=new FormData(form),commitMessage=String(d.get('commitMessage')||''),problems=commitMessageProblems(commitMessage);if(problems.length)throw new Error(problems.join(' '));const run=await startCommand({target:ui.projectId,resumeRunId:form.dataset.run,resumeConversation:form.dataset.resume==='true',commitMessage,commitIssueUrl:form.dataset.issue||undefined,publish:d.has('publish')},d.has('publish')?'Committing with your message, then publishing.':'Committing with your message.');expandedIssueRuns.add(run.id);modal.close();render();}),
 'batch-form':form=>submitForm(form,async()=>{
  const d=ui.batch,data=new FormData(form);d.publish=data.has('publish');if(data.has('next'))d.next=data.get('next')==='true';d.standing=data.has('standing')?data.get('standing'):undefined;
  const projectIds=state.projects.filter(p=>p.queueTracked!==false&&d.ids.has(p.id)&&!batchSkip(p,d.command)).map(p=>p.id);
  const batch=d.command==='topup'?await api('/api/top-up',{projectIds,publish:d.publish}):await api('/api/project-runs',{command:d.command,projectIds,next:d.next,publish:['repair','goal','launch','train'].includes(d.command)&&d.publish,...(d.command==='status'&&d.standing!==undefined?{standing:d.standing}:{})});
  d.ids=new Set();modal.close();
  toast(`${ACTIONS[batch.command].label} started across ${plural(batch.projects.filter(x=>x.status!=='skipped').length,'project')}.`);await load();
 }),
 'resume-contributions':form=>submitForm(form,async()=>{
  const p=await api(`/api/projects/${encodeURIComponent(form.dataset.id)}/contributions`,{paused:false,cap:Number(form.elements.cap.value)}).catch(e=>{throw /^(Endpoint )?not found\.?$/i.test(e.message)?new Error('The server has not loaded this yet. It restarts on its own once running agents finish their turn; try again then.'):e;});
  modal.close();await load();toast(`Contributions resumed for ${p.name||'the project'}.`,'success');}),
 'onboarding-form':form=>submitForm(form,async()=>{ui.onboardingError='';try{const run=await api('/api/commands',{command:'bootstrap',repository:ui.onboardingRepository,publish:false,merge:false});ui.onboardingRunId=run.id;await load();}catch(e){ui.onboardingError=e.message;refreshModal();}}),
 'review-form':form=>submitForm(form,async()=>{
  const body=String(new FormData(form).get('body')||'').trim();reviewEdits.set(form.dataset.key,body);
  const acknowledged=Boolean(form.querySelector('[name="acknowledged"]')?.checked);
  let posted;
  const run=state.runs.find(r=>r.id===form.dataset.run),x=run?.reviewResults?.reviews?.find(v=>v.url===form.dataset.url);
  const inline=x?.inline?.length?inlineEdits(form,x):undefined;
  try{posted=await api('/api/reviews/post',{runId:form.dataset.run,url:form.dataset.url,event:form.dataset.event,body,inline,acknowledged});}
  catch(e){
   // The server found something the dialog could not, such as CI that changed since the review: show it with the same tick.
   const found=e.data?.contradictions,box=form.querySelector('[data-clash]');
   if(found?.length&&box&&!acknowledged)box.innerHTML=`<div class="review-missed review-clash"><p><strong>Check before posting (${found.length}).</strong></p><ul>${found.map(t=>`<li>${esc(t)}</li>`).join('')}</ul><label class="check-row"><input type="checkbox" name="acknowledged"> I read these and still want to post</label></div>`;
   throw e;
  }
  modal.close();toast(posted?.verified===false?`GitHub recorded the review as ${posted.state||'unknown'}. Check it on the PR.`:REVIEW_EVENT[form.dataset.event]?.done||'Posted on GitHub.',posted?.verified===false?'error':undefined);await load();
 }),
 'bulk-form':form=>submitForm(form,async()=>{
  const {all}=bulkChosen(),data=new FormData(form),serial=ui.bulkMode==='serial';
  const items=all.map(({pr,step})=>({prId:pr.id,command:step.kind==='fix'?ui.bulkFix:step.kind}));
  const q=await api('/api/pr-queue',{items,serial,publish:true,fullAccess:data.has('fullAccess'),standing:String(data.get('standing')||'')});
  const mine=items.map(i=>q.items.findLast(x=>x.prId===i.prId)).filter(Boolean),skipped=mine.filter(i=>i.status==='skipped');
  ui.bulkPRs=[];modal.close();await load();
  if(skipped.length===mine.length)throw new Error(skipped.map(i=>`#${i.number}: ${i.reason}`).join(' ')||'Nothing started.');
  toast(`${serial?'One agent is working through':'Started on'} ${plural(mine.length-skipped.length,'PR')}.${skipped.length?` Skipped: ${skipped.map(i=>`#${i.number} ${i.reason}`).join(' ')}`:''}`,skipped.length?'error':undefined);
 }),
 'quiet-close-form':form=>submitForm(form,async()=>{
  const ids=quietChosen().map(pr=>pr.id),r=await api('/api/prs/close-unanswered',{prIds:ids,comment:String(new FormData(form).get('comment')||''),summary:new FormData(form).has('summary')});
  ui.bulkPRs=[];modal.close();await load();
  const why=r.skipped.map(x=>`#${x.number} ${x.reason}`).join(' ');
  if(!r.closed.length)throw new Error(why||'Nothing closed.');
  toast(`Closed ${plural(r.closed.length,'PR')}.${why?` Kept open: ${why}`:''}`,r.skipped.length?'error':undefined);
 }),
 'ask-form':form=>submitForm(form,async()=>{
  const close=form.dataset.close==='1',r=await api(`/api/prs/${form.dataset.id}/comment`,{key:form.dataset.key,body:new FormData(form).get('body'),close});
  modal.close();toast(close?`Commented on and closed #${r.number}.`:`Comment posted on #${r.number}.`);await load();
 }),
 'import-form':form=>submitForm(form,async()=>{
  const pr=await api('/api/prs',{url:new FormData(form).get('url'),mode:'goal'});
  const p=projectOf(pr);if(p)setProject(p.id);else ui.projectId='all';
  await load();modal.close();ui.prState=pr.state==='OPEN'?'open':landed(pr)?'merged':'unmerged';ui.prNeedsYou=false;go('prs');toast('Pull request tracked. You’re looking at live GitHub data.');prDetail(pr.id);
 }),
 'settings-form':form=>submitForm(form,async()=>{
  const data=new FormData(form);
  await api('/api/settings',{worktreeRoot:data.get('worktreeRoot')});
  await api('/api/projects/discover',{});await load();toast('Settings saved.');
  form.querySelector('[type="submit"]').disabled=false;
 })
};
submits['request-review-form']=form=>actions.confirmRequestReview(form.querySelector('[data-do="confirmRequestReview"]'));
document.addEventListener('submit',e=>{const fn=submits[e.target.id];if(fn){e.preventDefault();fn(e.target);}});

/* ───────────────────────── Boot ───────────────────────── */

readRoute({startup:true});render();
load().then(()=>{if(ui.page==='skills')loadSkills();const p=project();if(p&&!p.observedAt&&p.provider==='github')syncProject(p,true);});
loadConnections();
let backgroundTimer,backgroundLoading=false;
const stream=new EventSource('/api/events');
// The event stream drops whenever the server stops, so a drop that outlasts a brief blip means it is restarting.
let rebootTimer;
const rebootShow=()=>{if(document.getElementById('reboot-overlay'))return;document.body.insertAdjacentHTML('beforeend',`<div id="reboot-overlay" class="reboot-overlay" role="alertdialog" aria-modal="true" aria-labelledby="reboot-title"><div class="reboot-card"><span class="spinner" aria-hidden="true"></span><h2 id="reboot-title">Restarting Warp Speed</h2><p>The server is rebooting. This closes by itself when it is back.</p></div></div>`);};
stream.addEventListener('error',()=>{clearTimeout(rebootTimer);rebootTimer=setTimeout(()=>{if(stream.readyState!==EventSource.OPEN)rebootShow();},700);});
stream.addEventListener('open',()=>{clearTimeout(rebootTimer);const o=document.getElementById('reboot-overlay');if(o){o.remove();load(true);}});
// Dev-mode live reload. Events are queued until the lazily loaded module is ready; they are never sent outside dev mode.
let devHandler=null;const devQueue=[],onDev=e=>devHandler?devHandler(e):devQueue.push(e);
stream.addEventListener('dev-hello',onDev);stream.addEventListener('dev-reload',onDev);
import('./dev-reload.js').then(m=>{devHandler=m.devReload();devQueue.splice(0).forEach(devHandler);},()=>{});
// Updates arrive in bursts while an agent works: wait for a quiet moment, but never more than a second behind.
let burstStart=0;
stream.onmessage=()=>{
 const now=Date.now();burstStart||=now;clearTimeout(backgroundTimer);
 backgroundTimer=setTimeout(async()=>{burstStart=0;if(backgroundLoading){stream.onmessage();return;}backgroundLoading=true;try{await load(true);}finally{backgroundLoading=false;}},Math.max(0,Math.min(300,burstStart+1000-now)));
};
