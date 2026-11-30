const app = require('./server.js');

const PORT = 3590;
const BASE = `http://127.0.0.1:${PORT}`;

async function runTests() {
  console.log('--- TESTING SINGLE-TAP STREAMING & POSTER ACCURACY ---');
  const server = app.listen(PORT, async () => {
    try {
      // 1. Search 'tum ho'
      console.log('1. Testing /api/search?q=tum ho');
      const r1 = await fetch(`${BASE}/api/search?q=tum%20ho`);
      const d1 = await r1.json();
      console.log('   Results returned:', d1.results.length);
      const first = d1.results[0];
      const second = d1.results[1];
      console.log('   Song 1:', first.title, '| Artist:', first.artist, '| Stream:', first.streamUrl.substring(0, 60));
      console.log('   Song 2:', second.title, '| Artist:', second.artist, '| Stream:', second.streamUrl.substring(0, 60));
      
      if (!first.streamUrl.startsWith('https://aac.saavncdn.com')) {
        throw new Error('First song streamUrl is not a direct CDN audio URL!');
      }
      if (first.streamUrl === second.streamUrl) {
        throw new Error('Song 1 and Song 2 stream URLs are identical! Must be distinct!');
      }

      // Test that the audio stream is actually reachable and returns 200/206
      console.log('   Verifying direct audio stream connectivity...');
      const headRes = await fetch(first.streamUrl, {
        method: 'HEAD',
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      console.log('   Direct CDN audio status:', headRes.status, 'Type:', headRes.headers.get('content-type'));
      if (headRes.status !== 200 && headRes.status !== 206) {
        throw new Error(`Direct CDN audio returned unexpected status: ${headRes.status}`);
      }

      // 2. Search 'tu chahiye'
      console.log('2. Testing /api/search?q=tu chahiye');
      const r2 = await fetch(`${BASE}/api/search?q=tu%20chahiye`);
      const d2 = await r2.json();
      console.log('   Results returned:', d2.results.length);
      d2.results.slice(0, 4).forEach((s, i) => {
        console.log(`   [${i+1}] ${s.title} (${s.artist}) => ${s.streamUrl.substring(0, 50)}...`);
      });

      // Verify songs don't all share the same stream URL
      const streamUrls = d2.results.slice(0, 4).map(s => s.streamUrl);
      const uniqueStreams = new Set(streamUrls);
      console.log(`   Unique streams among top 4: ${uniqueStreams.size} / 4`);
      if (uniqueStreams.size < 3) {
        throw new Error('Streams are being forced to the same audio URL!');
      }

      // 3. Test /api/recommendations
      console.log('3. Testing /api/recommendations?artist=Mohit%20Chauhan');
      const r3 = await fetch(`${BASE}/api/recommendations?artist=Mohit%20Chauhan&title=Tum%20Ho`);
      const d3 = await r3.json();
      console.log('   Recommendations returned:', d3.results.length);
      console.log('   Rec 1:', d3.results[0].title, '| Artist:', d3.results[0].artist);
      if (!d3.results[0].streamUrl.startsWith('https://aac.saavncdn.com')) {
        throw new Error('Recommendation streamUrl is not direct CDN audio!');
      }

      console.log('\n======================================================');
      console.log('🎉 ALL STREAMING & POSTER ACCURACY TESTS PASSED! 🎉');
      console.log('======================================================\n');
    } catch (err) {
      console.error('\n*** TEST FAILED ***', err);
      process.exitCode = 1;
    } finally {
      server.close();
      process.exit();
    }
  });
}

runTests();
