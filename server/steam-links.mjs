const key = 'steam-links-v1';
const options = {type:'json', consistency:'strong'};

export async function linkedAccount(store, username) {
  const links = (await store.getWithMetadata(key,options))?.data ?? [];
  return links.find(link => link.username === username || 'steam:' + link.profile.steamId === username);
}

export async function attachSteam(store, username, profile) {
  for (let attempt=0; attempt<8; attempt++) {
    const snapshot = await store.getWithMetadata(key,options);
    const links = snapshot?.data ?? [];
    const owner = links.find(link => link.profile.steamId === profile.steamId);
    const linked = links.find(link => link.username === username);
    if (owner && owner.username !== username) return 'conflict';
    if (linked) return linked.profile.steamId === profile.steamId ? 'linked' : 'conflict';
    if (snapshot && !snapshot.etag) throw new Error('Missing link revision');
    const saved = await store.setJSON(key, [...links,{username,profile}],
      snapshot ? {onlyIfMatch:snapshot.etag} : {onlyIfNew:true});
    if (saved.modified) return 'linked';
  }
  throw new Error('Link update contention');
}
