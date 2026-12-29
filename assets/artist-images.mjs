// Published photos replace only the corresponding catalog image.
const images = new Map([
  ["black-bolt", {"original":"896102566_1464027505706442_3422555228781551037_n.avif","credit":"Courtesy of Black Bolt's Facebook page.","source":"https://www.facebook.com/blackboltboise/"}],
  ["blanket-ghost", {"original":"345636269_1171044086901500_2199673441679212844_n.jpg","credit":"Image from Blanket Ghost on Spotify.","source":"https://open.spotify.com/artist/493glsi330T8KLsym0O6sE"}],
  ["canyon-kids", {"original":"476872199_9807202262631831_7886997667139224606_n.jpg","credit":"Image from Canyon Kids on Spotify.","source":"https://open.spotify.com/artist/3Hpn25JEvEDezWIeCI4kR6"}],
  ["dedicated-servers", {"original":"491921362_1504412077579415_3452169056525211048_n.jpg","credit":"Image from Dedicated Servers on Facebook.","source":"https://www.facebook.com/thededicatedservers/"}],
  ["deep-heaven", {"original":"572261710_122218213214324091_3072553200274713483_n.jpg","credit":"Courtesy of Deep Heaven's Facebook Page.","source":"https://www.facebook.com/deepheavenband/"}],
  ["dumn", {"original":"906529687_1691363636334313_6805897562322196834_n.avif","credit":"Courtesy of Dumn's Facebook Profile.","source":"https://www.facebook.com/DumnBand/"}],
  ["emily-braden", {"original":"900253745_10175945615485262_98428433815436823_n.jpg","credit":"Image from Emily Braden on Facebook.","source":"https://www.facebook.com/songbody/"}],
  ["emily-tipton-band", {"original":"855970368_1422900203283236_7458286407472043216_n.jpg","credit":"Image from Emily Tipton Band on Facebook.","source":"https://www.facebook.com/emilytiptonmusic/"}],
  ["hummingbird-of-death", {"original":"168874382_138467261613889_4540113968607339809_n.jpg","credit":"Image from Hummingbird of Death on Facebook.","source":"https://www.facebook.com/pages/Hummingbird-Of-Death/312786553966"}],
  ["jilly-fm", {"storagePath":"control-room/released-media/725b3409-d016-45f9-be6b-40a3212766fe/3d4f9790-fe81-437f-87b0-ccc3157fe010.webp","credit":"Photo courtesy of Duck Club Presents.","source":"https://theduckclub.com/show/flamingosis-2025/","alt":"jilly.FM seated between two speakers, adjusting her sunglasses"}],
  ["kai-wachi", {"original":"859977877_1162298802891028_1923965451656575206_n.png","credit":"Image from Kai Wachi on Facebook.","source":"https://www.facebook.com/KaiWachi.Official/"}],
  ["larkspur", {"original":"678243374_122184221348450934_7985102061580816145_n.jpg","credit":"Image from LARKSPUR on Facebook.","source":"https://www.facebook.com/profile.php?id=61563528035631"}],
  ["luke-price", {"original":"904775519_1829706219156091_6736845554133983955_n.avif","credit":"Courtesy of Luke Price Facebook Profile.","source":"https://www.facebook.com/lukepricemusic/"}],
  ["maddie-zahm", {"original":"722147766_4411275992461541_5459516953935293871_n.png","credit":"Image from Maddie Zahm on Facebook.","source":"https://www.facebook.com/maddiezahmmusic/"}],
  ["magic-sword", {"original":"937624435_1904736703867592_7454937222481835270_n.png","credit":"Image from Magic Sword on Spotify.","source":"https://open.spotify.com/artist/6PzFRXjgGHQw6K4WeERMK1"}],
  ["pause-for-the-cause", {"original":"509437101_23983957874617760_8314600782870032522_n.jpg","credit":"Image from Pause For The Cause on Spotify.","source":"https://open.spotify.com/artist/0dseVbVLSChtS65D17bTP8"}],
  ["possessive", {"original":"476839005_602275809463210_1366173172235059600_n.jpg","credit":"Image from Possessive on Spotify.","source":"https://open.spotify.com/artist/2if8zIz7sCFBn4tBnZaQ8c"}],
  ["raccoon-tour", {"original":"562580443_18241863919288427_3872305232400103204_n.jpg","credit":"Image from Raccoon Tour on Facebook.","source":"https://www.facebook.com/RaccoonTourBand/"}],
  ["rodeo-screams", {"original":"470564686_18255682867261722_500323036077889726_n.jpg","credit":"Image from Rodeo Screams on Spotify.","source":"https://open.spotify.com/artist/0VRJtMrOVeD5pQvmFnuLQ0"}],
  ["ryan-curtis", {"original":"488071146_1195949172530515_7354108191067321943_n.jpg","credit":"Image from Ryan Curtis on Facebook.","source":"https://www.facebook.com/RyanCurtisMusic.ID/"}],
  ["street-fever", {"original":"658959986_18575715562062134_3727268436919635378_n.jpg","credit":"Image from Street Fever on Spotify.","source":"https://open.spotify.com/artist/0vr95mHdD2YEVeNXmGgYja"}],
  ["the-love-craft", {"original":"588656573_122112493329046336_7458338736831893235_n.jpg","credit":"Photo courtesy of The Lovecraft Facebook Profile","source":"https://www.facebook.com/profile.php?id=61581390084141"}],
  ["throes", {"original":"695070347_1675281990303462_2009308653155484107_n.jpg","credit":"Courtesy of THROES Facebook Profile.","source":"https://www.facebook.com/throestodust"}],
  ["trippy-hearts", {"original":"537621533_18166184107362408_6129732179328880060_n.jpg","credit":"Courtesy of Trippy Hearts Facebook Profile.","source":"https://www.facebook.com/trippyhearts"}],
]);

function matchesOriginal(artist, image) {
  if (image.storagePath) return artist.profile_image_path === image.storagePath;
  if (!artist.profile_image_url) return false;
  let original;
  try {
    original = new URL(artist.profile_image_url);
  } catch {
    return false;
  }
  return original.hostname.endsWith('.fbcdn.net') && original.pathname.endsWith('/' + image.original);
}

export function publishedArtistImage(artist) {
  const image = images.get(artist?.slug);
  if (!image || !matchesOriginal(artist, image)) return artist;
  return {
    ...artist,
    profile_image_url: new URL('../artists/' + artist.slug + '/' + artist.slug + '.jpg', import.meta.url).href,
    profile_image_title: artist.slug,
    profile_image_credit: image.credit,
    profile_image_alt_text: image.alt ?? artist.name
  };
}
