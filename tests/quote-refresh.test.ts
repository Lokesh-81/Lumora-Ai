import {test} from "node:test"
import assert from "node:assert/strict"
import {ACTIVE_QUOTE_HEADERS,ACTIVE_QUOTE_REFRESH_MS,ACTIVE_QUOTE_SWR,fastQuoteUrl,quoteRefreshInterval,quoteTimeLabel} from "../lib/quote-refresh"

test("active selected instruments request five-second snapshots, not cached details",()=>{
  assert.equal(fastQuoteUrl(" ^nsei "),"/api/quote?price=1&symbols=%5ENSEI")
  assert.equal(quoteRefreshInterval({marketState:"REGULAR"}),5000)
  assert.equal(quoteRefreshInterval({marketState:"PRE"}),5000)
  assert.equal(quoteRefreshInterval(undefined),5000)
  assert.equal(quoteRefreshInterval({marketState:"CLOSED",assetType:"CRYPTOCURRENCY"}),5000)
  assert.equal(ACTIVE_QUOTE_SWR.refreshWhenHidden,false)
  assert.equal(ACTIVE_QUOTE_SWR.refreshWhenOffline,false)
})
test("closed market cadence accelerates before next session",()=>{
  assert.equal(quoteRefreshInterval({marketState:"CLOSED"},100000),60000)
  assert.equal(quoteRefreshInterval({marketState:"CLOSED",nextEventAt:108000},100000),8000)
  assert.equal(quoteRefreshInterval({marketState:"CLOSED",nextEventAt:101000},100000),5000)
})
test("active snapshots cannot use stale-while-revalidate, browser must revalidate",()=>{
  assert.match(ACTIVE_QUOTE_HEADERS["Cache-Control"],/max-age=0/)
  assert.doesNotMatch(ACTIVE_QUOTE_HEADERS["Vercel-CDN-Cache-Control"],/stale-while-revalidate/)
  assert.ok(3000 < ACTIVE_QUOTE_REFRESH_MS)
  assert.equal(quoteTimeLabel(undefined),"Provider timestamp unavailable")
  assert.match(quoteTimeLabel(Date.UTC(2027,0,1,5,30,45)),/11:00:45 IST/)
})
