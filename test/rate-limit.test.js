import test from 'node:test';import assert from 'node:assert/strict';
import {parseRateLimit,pauseFor,SECONDARY_WAIT} from '../lib/rate-limit.js';

const now=Date.parse('2026-10-07T02:22:00Z'),reset=Math.floor(now/1000)+2400;
const body=(graphql)=>JSON.stringify({resources:{core:{limit:5000,remaining:4800,used:200,reset},graphql:{limit:5000,remaining:graphql,used:5000-graphql,reset},search:{limit:30,remaining:30,reset}}});

test('the API budget lists each bucket with its reset time',()=>{
  const l=parseRateLimit(body(4991),'t');
  assert.deepEqual(l.buckets.map(b=>[b.name,b.remaining,b.limit]),[['GraphQL',4991,5000],['REST',4800,5000],['Search',30,30]]);
  assert.equal(l.buckets[0].resetAt,new Date(reset*1000).toISOString());
  assert.equal(parseRateLimit('not json'),null);
});

test('an empty bucket pauses until its reset; otherwise it is the secondary limit',()=>{
  const primary=pauseFor(parseRateLimit(body(0)),{now});
  assert.equal(primary.limit,'primary');assert.equal(primary.bucket,'GraphQL');assert.equal(primary.retryAt,new Date(reset*1000).toISOString());
  const secondary=pauseFor(parseRateLimit(body(4991)),{now,error:'You have exceeded a secondary rate limit'});
  assert.equal(secondary.limit,'secondary');assert.equal(Date.parse(secondary.retryAt),now+SECONDARY_WAIT);assert.match(secondary.message,/no counter/);
  assert.equal(pauseFor(null,{now,error:'API rate limit exceeded'}).limit,'unknown');
});
