const VOYAGER_BASE = 'https://www.linkedin.com/voyager/api';

function getVoyagerCredentials() {
  const liAt = process.env.LINKEDIN_LI_AT;
  const jsessionId = process.env.LINKEDIN_JSESSIONID;
  const lidc = process.env.LINKEDIN_LIDC;
  const bcookie = process.env.LINKEDIN_BCOOKIE;

  if (!liAt || liAt === 'your_li_at_cookie_here') {
    throw new Error(
      'LinkedIn Voyager not configured. To set up:\n' +
      '1. Open linkedin.com in Chrome, log in\n' +
      '2. DevTools → Application → Cookies → linkedin.com\n' +
      '3. Copy these cookie values into .env:\n' +
      '   LINKEDIN_LI_AT, LINKEDIN_JSESSIONID, LINKEDIN_LIDC, LINKEDIN_BCOOKIE'
    );
  }

  if (!jsessionId || !lidc || !bcookie) {
    throw new Error(
      'Missing Voyager cookies. All four are required in .env:\n' +
      'LINKEDIN_LI_AT, LINKEDIN_JSESSIONID, LINKEDIN_LIDC, LINKEDIN_BCOOKIE'
    );
  }

  return { liAt, jsessionId, lidc, bcookie };
}

function voyagerHeaders() {
  const { liAt, jsessionId, lidc, bcookie } = getVoyagerCredentials();
  const csrfToken = jsessionId.startsWith('ajax:') ? jsessionId : `ajax:${jsessionId}`;

  return {
    'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'csrf-token': csrfToken,
    'accept': 'application/vnd.linkedin.normalized+json+2.1',
    'x-restli-protocol-version': '2.0.0',
    'x-li-lang': 'en_US',
    'x-li-track': JSON.stringify({
      clientVersion: '1.13.42372',
      osName: 'web',
      timezoneOffset: 0,
      deviceFormFactor: 'DESKTOP',
      mpName: 'voyager-web'
    }),
    'x-requested-with': 'XMLHttpRequest',
    'cookie': `li_at=${liAt}; JSESSIONID="${csrfToken}"; lidc=${lidc}; bcookie="${bcookie}"`
  };
}

async function voyagerRequest(path) {
  const url = `${VOYAGER_BASE}${path}`;
  const response = await fetch(url, { headers: voyagerHeaders(), redirect: 'manual' });

  if (response.status === 302) {
    throw new Error('LinkedIn session expired. Run ./refresh-cookies.sh to fix.');
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error('LinkedIn CSRF check failed. Ensure JSESSIONID matches your li_at session.');
  }
  if (response.status === 429) {
    throw new Error('LinkedIn rate limited. Wait a few minutes before retrying.');
  }
  if (!response.ok) {
    throw new Error(`Voyager API error (${response.status}): ${response.statusText}`);
  }

  return response.json();
}

async function voyagerMutation(path, body) {
  const { liAt, jsessionId, lidc, bcookie } = getVoyagerCredentials();
  const csrfToken = jsessionId.startsWith('ajax:') ? jsessionId : `ajax:${jsessionId}`;

  const url = `${VOYAGER_BASE}${path}`;
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'origin': 'https://www.linkedin.com',
      'referer': 'https://www.linkedin.com/feed/',
      'csrf-token': csrfToken,
      'content-type': 'application/json',
      'x-restli-protocol-version': '2.0.0',
      'x-li-lang': 'en_US',
      'x-li-track': JSON.stringify({
        clientVersion: '1.13.42372',
        osName: 'web',
        timezoneOffset: 0,
        deviceFormFactor: 'DESKTOP',
        mpName: 'voyager-web'
      }),
      'x-requested-with': 'XMLHttpRequest',
      'cookie': `li_at=${liAt}; JSESSIONID="${csrfToken}"; lidc=${lidc}; bcookie="${bcookie}"`
    },
    body: JSON.stringify(body)
  });

  if (response.status === 302) {
    throw new Error('LinkedIn session expired. Run ./refresh-cookies.sh to fix.');
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error('LinkedIn CSRF check failed on mutation. Run ./refresh-cookies.sh to fix.');
  }
  if (response.status === 429) {
    throw new Error('LinkedIn rate limited. Wait a few minutes before retrying.');
  }

  return response;
}

const REACT_QUERY_ID = process.env.LINKEDIN_REACT_QUERY_ID ||
  'voyagerSocialDashReactions.b731222600772fd42464c0fe19bd722b';

const URL_PREVIEW_QUERY_ID = 'voyagerContentcreationDashUpdateUrlPreview.8bcffc41bebe79cade03f6e7740ca941';

export async function warmUrlPreview(url) {
  const encoded = encodeURIComponent(url);
  const path = `/graphql?variables=(url:${encoded})&queryId=${URL_PREVIEW_QUERY_ID}`;
  const result = await voyagerRequest(path);
  return result;
}

export async function reactToContent(targetUrn, reactionType = 'LIKE') {
  const validReactions = ['LIKE', 'PRAISE', 'INTEREST', 'CURIOSITY', 'EMPATHY'];
  if (!validReactions.includes(reactionType)) {
    throw new Error(`Invalid reaction type. Must be one of: ${validReactions.join(', ')}`);
  }

  const response = await voyagerMutation(
    `/graphql?action=execute&queryId=${REACT_QUERY_ID}`,
    {
      includeWebMetadata: true,
      queryId: REACT_QUERY_ID,
      variables: {
        threadUrn: targetUrn,
        entity: { reactionType }
      }
    }
  );

  if (response.status === 200) {
    const data = await response.json();
    const result = data?.value?.data?.createSocialDashReactions;
    if (result?.resourceKey) {
      return {
        success: true,
        reactionUrn: result.resourceKey,
        targetUrn,
        reactionType
      };
    }
    const error = data?.value?.errors?.[0]?.message;
    if (error) throw new Error(error);
  }

  if (response.status === 404) {
    throw new Error(
      'Reaction queryId has rotated (LinkedIn deploys new hashes periodically).\n' +
      'To fix: like any post/comment in Firefox → DevTools → Network → filter "graphql" →\n' +
      'find the request with "voyagerSocialDashReactions" → copy the queryId value →\n' +
      'set LINKEDIN_REACT_QUERY_ID in .env'
    );
  }

  if (response.status === 409) {
    return { success: false, error: 'Already reacted to this content' };
  }

  const text = await response.text();
  throw new Error(`React failed (${response.status}): ${text.substring(0, 200)}`);
}

function extractShareId(urnOrUrl) {
  const shareMatch = urnOrUrl.match(/urn:li:share:(\d+)/);
  if (shareMatch) return shareMatch[1];

  const updateMatch = urnOrUrl.match(/update\/urn:li:share:(\d+)/);
  if (updateMatch) return updateMatch[1];

  const activityMatch = urnOrUrl.match(/urn:li:activity:(\d+)/);
  if (activityMatch) return activityMatch[1];

  const urlMatch = urnOrUrl.match(/activity[:-](\d+)/);
  if (urlMatch) return urlMatch[1];

  return urnOrUrl;
}

export async function getPostInsights(postIdentifier) {
  const id = extractShareId(postIdentifier);

  // ugcPosts cannot be looked up by their own URN (500), only by their activity URN, which
  // the pipeline keeps as activity_urn; an activity id is queried directly, not as a share.
  const shareUrn = /activity[:-]\d+/.test(String(postIdentifier)) ? `urn:li:activity:${id}` : `urn:li:share:${id}`;
  const data = await voyagerRequest(
    `/feed/updatesV2?q=backendUrnOrNss&urnOrNss=${encodeURIComponent(shareUrn)}&commentsCount=20&likesCount=20`
  );

  // New response format: elements[0].socialDetail
  const el = data?.elements?.[0];
  if (el?.socialDetail) {
    return parseElementsResponse(el);
  }

  const included = data?.included || [];
  const hasActivityCounts = included.some(i =>
    i.$type === 'com.linkedin.voyager.feed.shared.SocialActivityCounts' &&
    i.urn?.startsWith('urn:li:activity:')
  );

  if (!hasActivityCounts) {
    const activityUrn = `urn:li:activity:${id}`;
    const retryData = await voyagerRequest(
      `/feed/updatesV2?q=backendUrnOrNss&urnOrNss=${encodeURIComponent(activityUrn)}&commentsCount=20&likesCount=20`
    );
    const retryEl = retryData?.elements?.[0];
    if (retryEl?.socialDetail) return parseElementsResponse(retryEl);
    return parseResponse(retryData);
  }

  return parseResponse(data);
}

function parseElementsResponse(el) {
  const social = el.socialDetail;
  const counts = social.totalSocialActivityCounts || {};

  const reactions = {};
  if (counts.reactionTypeCounts?.length) {
    for (const r of counts.reactionTypeCounts) {
      reactions[r.reactionType] = r.count;
    }
  }

  const commentElements = social.comments?.elements || [];
  const commentsList = commentElements.map(c => {
    const actor = c.commenter?.['com.linkedin.voyager.feed.MemberActor'];
    const mini = actor?.miniProfile || c.commenterForDashConversion;
    return {
      author: mini ? (mini.firstName + ' ' + mini.lastName).trim() : (c.commenterForDashConversion?.title?.text || 'Unknown'),
      subtitle: mini?.occupation || null,
      text: c.commentV2?.text || c.comment?.values?.[0]?.value || '',
      created: c.createdTime || null,
      permalink: c.permalink || null
    };
  });

  const reactionElements = social.reactionElements || [];
  const reactionsList = reactionElements.map(r => {
    const mini = r.image?.attributes?.[0]?.miniProfile;
    return {
      author: mini ? (mini.firstName + ' ' + mini.lastName).trim() : 'Unknown',
      occupation: mini?.occupation || null,
      type: r.reactionType || 'LIKE'
    };
  });

  return {
    likes: counts.numLikes || 0,
    comments: counts.numComments || 0,
    shares: counts.numShares || 0,
    impressions: counts.numImpressions || null,
    reactions: Object.keys(reactions).length > 0 ? reactions : undefined,
    commentsList: commentsList.length > 0 ? commentsList : undefined,
    reactionsList: reactionsList.length > 0 ? reactionsList : undefined,
    activityUrn: counts.urn || social.urn
  };
}

function parseResponse(data) {
  const included = data?.included || [];

  const activityCounts = included.find(i =>
    i.$type === 'com.linkedin.voyager.feed.shared.SocialActivityCounts' &&
    // Shares label their counts with the activity URN; ugcPosts (Open to Work shares, native
    // video) label them with the ugcPost URN, even when looked up by activity.
    (i.urn?.startsWith('urn:li:activity:') || i.urn?.startsWith('urn:li:ugcPost:')) &&
    !i.urn?.includes('comment')
  );

  if (!activityCounts) {
    throw new Error('Post not found or no engagement data available.');
  }

  const comments = included.filter(i => i.$type === 'com.linkedin.voyager.feed.Comment');

  const commentsList = comments.map(c => ({
    author: c.commenterForDashConversion?.title?.text || 'Unknown',
    subtitle: c.commenterForDashConversion?.subtitle || null,
    text: c.commentV2?.text || c.comment?.values?.[0]?.value || '',
    created: c.createdTime || null,
    permalink: c.permalink || null
  }));

  const reactions = {};
  if (activityCounts.reactionTypeCounts?.length) {
    for (const r of activityCounts.reactionTypeCounts) {
      reactions[r.reactionType] = r.count;
    }
  }

  const profiles = {};
  included.filter(i => i.$type === 'com.linkedin.voyager.identity.shared.MiniProfile').forEach(p => {
    profiles[p.entityUrn] = { firstName: p.firstName, lastName: p.lastName, occupation: p.occupation };
  });

  const likeEntities = included.filter(i => i.$type === 'com.linkedin.voyager.feed.Like');
  const reactionsList = likeEntities.map(l => {
    const profileRef = l.actor?.['*miniProfile'];
    const profile = profileRef ? profiles[profileRef] : null;
    return {
      author: profile ? `${profile.firstName} ${profile.lastName}`.trim() : 'Unknown',
      occupation: profile?.occupation || null,
      type: 'LIKE'
    };
  }).filter(r => r.author !== 'Unknown');

  return {
    likes: activityCounts.numLikes || 0,
    comments: activityCounts.numComments || 0,
    shares: activityCounts.numShares || 0,
    impressions: activityCounts.numImpressions || null,
    views: activityCounts.numViews || undefined,
    reactions: Object.keys(reactions).length > 0 ? reactions : undefined,
    commentsList: commentsList.length > 0 ? commentsList : undefined,
    reactionsList: reactionsList.length > 0 ? reactionsList : undefined,
    activityUrn: activityCounts.urn
  };
}

export async function verifySession() {
  const data = await voyagerRequest('/me');
  return {
    authenticated: true,
    name: `${data?.localizedFirstName || ''} ${data?.localizedLastName || ''}`.trim() || data?.data?.localizedFirstName || 'OK',
    entityUrn: data?.entityUrn || data?.data?.entityUrn || null
  };
}

export async function listOwnPosts(count = 5) {
  const me = await voyagerRequest('/me');
  const profileId = me?.entityUrn?.replace('urn:li:fs_miniProfile:', '') ||
    me?.miniProfile?.entityUrn?.replace('urn:li:fs_miniProfile:', '');

  const profileUrn = profileId
    ? `urn:li:fsd_profile:${profileId}`
    : 'urn:li:fsd_profile:ACoAAAHFG0cB14Q-GG9X7U_QR-hpqQl3J1vUbSo';

  const data = await voyagerRequest(
    `/graphql?variables=(start:0,count:${count},profileUrn:${encodeURIComponent(profileUrn)})&queryId=voyagerFeedDashProfileUpdates.f0f6fa508c9d2f2ee7fa5ff8e71e81a5`
  );

  const raw = JSON.stringify(data);
  const activities = [...new Set([...raw.matchAll(/urn:li:activity:(\d+)/g)].map(m => m[0]))];

  const posts = [];
  const included = data?.included || data?.data?.included || [];
  for (const item of included) {
    if (item.commentary?.text?.text) {
      const activityUrn = item.socialDetail?.urn || item['*socialDetail'] || '';
      posts.push({
        activityUrn,
        text: item.commentary.text.text.substring(0, 120),
        created: item.publishedAt || null
      });
    }
  }

  return { activities, posts };
}

const SHARE_QUERY_ID = process.env.LINKEDIN_SHARE_QUERY_ID ||
  'voyagerContentcreationDashShares.279996efa5064c01775d5aff003d9377';

export async function voyagerPost(content, linkUrl = null) {
  let mediaUrn = null;

  if (linkUrl) {
    const previewData = await warmUrlPreview(linkUrl);
    mediaUrn = previewData?.included?.[0]?.metadata?.shareMediaUrn ||
      previewData?.included?.[0]?.metadata?.backendUrn || null;

    if (!mediaUrn) {
      throw new Error(
        `URL preview warm succeeded but no article URN returned for: ${linkUrl}\n` +
        `LinkedIn may not be able to crawl this URL. Check OG tags are accessible.`
      );
    }
  }

  const post = {
    allowedCommentersScope: 'ALL',
    commentary: {
      attributesV2: [],
      text: content
    },
    intendedShareLifeCycleState: 'PUBLISHED',
    origin: 'FEED',
    visibilityDataUnion: {
      visibilityType: 'ANYONE'
    }
  };

  if (mediaUrn) {
    post.media = {
      category: 'URN_REFERENCE',
      mediaUrn: mediaUrn,
      originalUrl: null
    };
  }

  const body = {
    includeWebMetadata: true,
    queryId: SHARE_QUERY_ID,
    variables: { post }
  };

  const response = await voyagerMutation(
    `/graphql?action=execute&queryId=${SHARE_QUERY_ID}`,
    body
  );

  if (response.status === 404) {
    throw new Error(
      'Share queryId has rotated (LinkedIn deploys new hashes periodically).\n' +
      'To fix: post anything in Firefox → DevTools → Network → filter "graphql" →\n' +
      'find the request with "voyagerContentcreationDashShares" → copy the queryId value →\n' +
      'set LINKEDIN_SHARE_QUERY_ID in .env'
    );
  }

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Voyager post failed (${response.status}): ${text.substring(0, 300)}`);
  }

  const data = await response.json();

  const { writeFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const debugPath = fileURLToPath(new URL('../.last-voyager-post-response.json', import.meta.url));
  try { writeFileSync(debugPath, JSON.stringify(data, null, 2)); } catch {}

  const shareUrn = data?.value?.data?.createContentcreationDashShares?.urn ||
    data?.data?.data?.createContentcreationDashShares?.urn ||
    data?.value?.data?.createContentcreationDashShares?.resourceKey ||
    data?.data?.createContentcreationDashShares?.urn;

  if (!shareUrn) {
    const urnSearch = JSON.stringify(data).match(/urn:li:(?:share|activity):\d+/);
    if (urnSearch) {
      return {
        success: true,
        id: urnSearch[0],
        url: `https://www.linkedin.com/feed/update/${urnSearch[0]}/`,
        content,
        method: 'voyager'
      };
    }
    const headerUrn = response.headers.get('x-restli-id') || response.headers.get('x-linkedin-id');
    return {
      success: true,
      id: headerUrn || null,
      url: headerUrn ? `https://www.linkedin.com/feed/update/${headerUrn}/` : null,
      content,
      method: 'voyager',
      warning: 'Post succeeded but URN could not be extracted from response. Check LinkedIn feed manually.'
    };
  }

  return {
    success: true,
    id: shareUrn,
    url: shareUrn ? `https://www.linkedin.com/feed/update/${shareUrn}/` : null,
    content,
    method: 'voyager'
  };
}
