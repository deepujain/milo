// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {lastReview,reReviewOf,reReviewMessage,previousReviews,previousReviewText} from '../lib/re-review.js';

const url='https://github.com/NVIDIA/NemoClaw/pull/12505';
const posted={kind:'review',id:'r1',status:'completed',startedAt:'2026-10-02T16:39:42Z',finishedAt:'2026-10-02T16:53:53Z',reviewUrls:[url],
  reviewResults:{reviews:[{number:12505,head:'2dbf625e7a',recommendation:'request-changes',posted:{event:'COMMENT',at:'2026-10-02T16:59:58Z',head:'2dbf625e7a'}}]}};

test('a request asked after the last posted review is a re-review', () => {
  const item={url,number:12505,repo:'NVIDIA/NemoClaw',title:'type inference route mutations',requestedBy:'rsliter',requestedAt:'2026-10-02T18:01:34Z'};
  const r=reReviewOf(item,[posted]);
  assert.deepEqual(r,{at:'2026-10-02T16:59:58Z',head:'2dbf625e7a',posted:'COMMENT',recommendation:'request-changes'});
  assert.equal(reReviewMessage({...item,reReview:r}),'rsliter asked you to re-review NVIDIA/NemoClaw#12505: type inference route mutations. You requested changes on 2dbf625; this request came after it.');
});

test('a request from before the last review, a running review, or no review is not a re-review', () => {
  assert.equal(reReviewOf({url,requestedAt:'2026-10-02T16:00:00Z'},[posted]),null);
  assert.equal(reReviewOf({url,requestedAt:'2026-10-02T18:01:34Z'},[{...posted,id:'r2',status:'running',startedAt:'2026-10-02T18:05:00Z',reviewResults:null}]),null);
  assert.equal(reReviewOf({url,requestedAt:'2026-10-02T18:01:34Z'},[]),null);
  assert.equal(reReviewOf({url},[posted]),null);
});

test('the newest review run wins, and a draft that was never posted is reported as such', () => {
  const draft={kind:'review',id:'r3',status:'completed',startedAt:'2026-10-02T19:00:00Z',finishedAt:'2026-10-02T19:10:00Z',reviewUrls:[url],reviewResults:{reviews:[{number:12505,head:'abc1234',recommendation:'approve'}]}};
  assert.equal(lastReview([posted,draft],url).runId,'r3');
  const item={url,number:12505,repo:'NVIDIA/NemoClaw',title:'t',author:'rsliter',requestedAt:'2026-10-02T20:00:00Z'};
  assert.match(reReviewMessage({...item,reReview:reReviewOf(item,[posted,draft])}),/Your last review of abc1234 was not posted/);
});

test('a re-review prompt carries the earlier review and asks for the status of each earlier finding', () => {
  const withComment={...posted,reviewResults:{reviews:[{...posted.reviewResults.reviews[0],comment:'1. [Blocking P2] exit code 0 on auth failure'}]}};
  const running={...withComment,id:'r9',status:'running',startedAt:'2026-10-02T21:00:00Z'};
  const draft={...withComment,id:'r5',startedAt:'2026-10-02T20:15:00Z',reviewResults:{reviews:[{number:12505,head:'2e1b632',recommendation:'request-changes',reviewUrl:null,comment:'1. rollback after ambiguous write'}]}};
  const prev=previousReviews([withComment,draft,running],[url,'https://github.com/NVIDIA/NemoClaw/pull/1']);
  assert.deepEqual(prev,[{url,head:'2dbf625e7a',recommendation:'request-changes',comment:'1. [Blocking P2] exit code 0 on auth failure'}]);
  assert.match(previousReviewText(prev),/Earlier findings:.*fixed at <short head SHA>.*still open/s);
  assert.equal(previousReviewText([]),'');
});
