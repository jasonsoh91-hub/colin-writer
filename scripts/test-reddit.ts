// Reddit adapter / OAuth smoke test.
//
// Run: npx tsx scripts/test-reddit.ts
//
// Verifies the Reddit source path end to end:
//   1. creds present in .env.local?
//   2. app-only OAuth token mints?
//   3. subreddit fetch returns real posts with engagement?
//
// Reddit anon .json hard-403s from datacenter IPs, so OAuth is the reliable path.
// Create a free "script" app at https://www.reddit.com/prefs/apps, then add to
// .env.local:
//   REDDIT_CLIENT_ID=xxxx
//   REDDIT_CLIENT_SECRET=xxxx

import fs from 'fs';
import path from 'path';

// Manually load .env.local (repo tsx scripts don't get Next's env injection).
const envPath = path.join(process.cwd(), '.env.local');
for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

async function main() {
  const id = process.env.REDDIT_CLIENT_ID;
  const secret = process.env.REDDIT_CLIENT_SECRET;

  console.log('── Reddit OAuth smoke test ──');
  console.log('REDDIT_CLIENT_ID    :', id ? `set (${id.slice(0, 4)}…)` : 'MISSING');
  console.log('REDDIT_CLIENT_SECRET:', secret ? 'set' : 'MISSING');

  if (!id || !secret) {
    console.log('\n✗ Creds missing. Create a "script" app at https://www.reddit.com/prefs/apps');
    console.log('  then add REDDIT_CLIENT_ID + REDDIT_CLIENT_SECRET to .env.local.');
    process.exit(1);
  }

  // 1. Mint an application-only bearer token.
  const basic = Buffer.from(`${id}:${secret}`).toString('base64');
  const tokRes = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'web:colin-writer-research:v1.0 (trend discovery)',
    },
    body: 'grant_type=client_credentials',
  });

  if (!tokRes.ok) {
    console.log(`\n✗ Token request failed: ${tokRes.status} ${tokRes.statusText}`);
    console.log(await tokRes.text());
    process.exit(1);
  }
  const tok = (await tokRes.json()) as { access_token?: string; expires_in?: number };
  if (!tok.access_token) {
    console.log('\n✗ No access_token in response:', tok);
    process.exit(1);
  }
  console.log(`\n✓ Token minted (expires in ${tok.expires_in}s)`);

  // 2. Fetch a subreddit through oauth.reddit.com.
  const sub = 'food';
  const listRes = await fetch(
    `https://oauth.reddit.com/r/${sub}/top?t=week&limit=5`,
    {
      headers: {
        Authorization: `Bearer ${tok.access_token}`,
        'User-Agent': 'web:colin-writer-research:v1.0 (trend discovery)',
      },
    },
  );

  if (!listRes.ok) {
    console.log(`\n✗ r/${sub} fetch failed: ${listRes.status} ${listRes.statusText}`);
    process.exit(1);
  }

  const json = (await listRes.json()) as {
    data?: { children?: { data: { title: string; ups?: number; num_comments?: number } }[] };
  };
  const posts = json.data?.children ?? [];
  console.log(`\n✓ r/${sub} returned ${posts.length} posts:`);
  for (const p of posts) {
    const d = p.data;
    console.log(`   [${(d.ups ?? 0) + (d.num_comments ?? 0)}] ${d.title.slice(0, 70)}`);
  }

  // 3. Run the real adapter to confirm the app path works identically.
  const { redditAdapter } = await import('../lib/sources/reddit');
  const { getIndustry } = await import('../lib/industries');
  const items = await redditAdapter.fetchItems(getIndustry('food'));
  console.log(`\n✓ redditAdapter.fetchItems(food) → ${items.length} items`);

  console.log('\nAll good — Reddit is wired. Restart the dev server to pick up the env change.');
}

main().catch(err => {
  console.error('✗ Unexpected error:', err);
  process.exit(1);
});
