/** Fills the local Firebase emulators with invented data. Refuses to run against a real project. */
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { Timestamp, getFirestore } from "firebase-admin/firestore";
import { STARTERS, seatPlayers } from "../src/lib/score-pad";

const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID ?? "";
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || !projectId.startsWith("demo-")) {
  throw new Error("The demo data only loads into local emulators with a project ID that starts with demo-.");
}

const app = initializeApp({ projectId });
const db = getFirestore(app);
const OWNER = "demo-owner";

const GAMES: Array<[string, string, string, number, number, number, number, boolean?]> = [
  ["Harbor Lights", "Worker placement", "Teal", 2, 5, 60, 90, true], ["Nine Foxes", "Bluffing", "Orange", 3, 6, 20, 40],
  ["Tin Rail", "Route building", "Dark blue", 2, 4, 90, 150, true], ["Moss", "Tile laying", "Green", 1, 4, 20, 30],
  ["Regent's Gambit", "Area control", "Maroon", 3, 5, 90, 120], ["Pocket Orchard", "Set collection", "Yellow", 2, 6, 15, 20, true],
  ["Deep Signal", "Cooperative", "Black", 1, 4, 120, 180], ["Papermill", "Engine building", "Tan", 2, 4, 45, 60],
  ["Lanternfish", "Deck building", "Purple", 2, 4, 45, 75, true], ["Quarry", "Drafting", "Gray", 2, 5, 60, 100],
  ["Salt & Cinder", "Trick taking", "Red", 3, 5, 30, 45], ["The Long Winter Market", "Economic", "Light blue", 2, 4, 90, 140],
  ["Copper Kettle", "Dice rolling", "Brown", 2, 5, 30, 45], ["Skylark", "Racing", "Sky blue", 2, 6, 30, 40],
  ["Hollow Crown", "Hidden roles", "Dark green", 5, 8, 30, 60], ["Marble Run", "Dexterity", "White", 2, 8, 15, 20],
  ["Vesper", "Abstract", "Navy blue", 2, 2, 20, 30], ["Beet Street", "Auction", "Pink", 3, 5, 45, 60],
];
const LETTERING: Record<string, string> = { "Tin Rail": "western", "Regent's Gambit": "classic", "Pocket Orchard": "playful", "Deep Signal": "space", Papermill: "typewriter", Skylark: "handwritten", "Hollow Crown": "fantasy", Quarry: "tall" };
const PLAYERS: Array<[string, string]> = [[OWNER, "Robin"], ["guest_ada", "Ada"], ["guest_theo", "Theo"], ["guest_june", "June"], ["guest_marcus", "Marcus"], ["guest_priya", "Priya"]];

async function main() {
  const now = Date.now();
  const at = Timestamp.fromMillis(now - 400 * 86_400_000);
  await getAuth(app).createUser({ uid: OWNER, email: "robin@example.com", password: "Demo-password-1", displayName: "Robin" }).catch(() => undefined);
  const home = db.collection("households").doc("demo-home");
  const batch = db.batch();
  batch.set(home, { name: "Demo Household", ownerId: OWNER, createdBy: OWNER, createdAt: at, updatedAt: at, archivedAt: null });
  batch.set(home.collection("members").doc(OWNER), { userId: OWNER, playerId: OWNER, displayName: "Robin", email: "robin@example.com", role: "owner", joinedAt: at });
  batch.set(db.collection("users").doc(OWNER), { displayName: "Robin", email: "robin@example.com", photoURL: null, createdAt: at, updatedAt: at });
  batch.set(db.collection("users").doc(OWNER).collection("memberships").doc(home.id), { householdId: home.id, householdName: "Demo Household", role: "owner", joinedAt: at });
  PLAYERS.forEach(([id, displayName]) => batch.set(home.collection("players").doc(id), { displayName, normalizedName: displayName.toLowerCase(), linkedUserId: id === OWNER ? OWNER : null, status: "active", createdAt: at, updatedAt: at }));
  GAMES.forEach(([name, gameMechanic, boxColor, minPlayers, maxPlayers, minTime, maxTime, isFavorite = false], index) => batch.set(home.collection("games").doc(`game-${index}`), {
    name, normalizedName: name.toLowerCase(), gameMechanic, boxColor, lettering: LETTERING[name] ?? "bold", minPlayers, maxPlayers, minTime, maxTime, isFavorite,
    description: "", categories: [], tags: [], ownershipScope: index === 16 ? "personal" : "household", ownerUserId: index === 16 ? OWNER : null, ownerDisplayName: index === 16 ? "Robin" : null,
    collectionStatus: index === 17 ? "wishlist" : "owned", availability: "available", kind: "base", parentGameId: null, imageUrl: "", bggId: "", yearPublished: null, activeLoanId: null, loanedTo: null, loanDueAt: null, createdAt: at, archivedAt: null,
  }));
  // A repeatable mix: some favorites come out often and a few never do.
  const rotation = [0, 5, 2, 8, 0, 3, 10, 5, 2, 12, 0, 7, 8, 5, 6, 2, 13, 0, 9, 5, 8, 1, 2, 0, 4, 5, 3, 10, 0, 2, 8, 6, 5, 0, 11, 7];
  rotation.forEach((gameIndex, index) => {
    const [name, , , minPlayers, maxPlayers, , maxTime] = GAMES[gameIndex]!;
    const seats = Math.min(PLAYERS.length, Math.max(minPlayers, Math.min(maxPlayers, 3 + (index % 2))));
    const table = Array.from({ length: seats }, (_, seat) => PLAYERS[(index * 2 + seat * (index % 3 === 0 ? 1 : 5)) % PLAYERS.length]!).filter((player, seat, all) => all.indexOf(player) === seat);
    const cooperative = gameIndex === 6;
    const scores = table.map((_, seat) => cooperative ? 0 : 38 + ((index * 17 + seat * 23 + gameIndex * 7) % 47));
    const playedAt = Timestamp.fromMillis(now - (2 + index * 9 + (index % 4) * 2) * 86_400_000);
    batch.set(home.collection("playSessions").doc(`play-${index}`), {
      gameId: `game-${gameIndex}`, gameNameSnapshot: name, playTime: maxTime - (index % 3) * 5, playedAt,
      players: table.map(([playerId, playerName], seat) => ({ playerId, ...(playerId === OWNER ? { userId: OWNER } : {}), name: playerName, score: scores[seat]!, isWinner: cooperative ? index % 2 === 0 : scores[seat] === Math.max(...scores) })),
      resultType: cooperative ? "cooperative" : "competitive", cooperativeOutcome: cooperative ? (index % 2 === 0 ? "win" : "loss") : null, rounds: [], tournamentId: null,
      notes: index === 0 ? "Decided on the last boat of the last round." : null, createdBy: OWNER, createdAt: playedAt, updatedAt: playedAt, archivedAt: null,
    });
  });
  const members: Array<[string, string]> = [["demo-ada", "Ada"], ["demo-theo", "Theo"]];
  members.forEach(([id, displayName]) => batch.set(home.collection("members").doc(id), { userId: id, playerId: id, displayName, email: `${displayName.toLowerCase()}@example.com`, role: "member", joinedAt: at }));
  const friday = new Date(now + 86_400_000);
  while (friday.getDay() !== 5) friday.setDate(friday.getDate() + 1);
  friday.setHours(19, 0, 0, 0);
  const night = { durationMinutes: 180, invitedUserIds: [OWNER, "demo-ada", "demo-theo"], createdBy: OWNER, createdAt: at, updatedAt: at, archivedAt: null };
  batch.set(home.collection("gameNights").doc("night-1"), { ...night, title: "Friday game night", startsAt: Timestamp.fromDate(friday), status: "planned", notes: "Ada is bringing snacks.",
    rsvps: [{ userId: OWNER, displayName: "Robin", status: "yes", guests: 0, comment: "" }, { userId: "demo-ada", displayName: "Ada", status: "yes", guests: 1, comment: "" }],
    nominations: [0, 2, 8].map((index) => ({ gameId: `game-${index}`, gameName: GAMES[index]![0], nominatedBy: OWNER })), votes: { [OWNER]: ["game-2", "game-0"], "demo-ada": ["game-2"] } });
  batch.set(home.collection("gameNights").doc("night-0"), { ...night, title: "Holiday games", startsAt: Timestamp.fromMillis(now - 12 * 86_400_000), status: "completed", notes: "", rsvps: [{ userId: OWNER, displayName: "Robin", status: "yes", guests: 2, comment: "" }], nominations: [], votes: {} });
  const ids = PLAYERS.slice(0, 4).map(([id]) => id);
  const tournament = { playerIds: ids, playerNames: PLAYERS.slice(0, 4).map(([, name]) => name), createdBy: OWNER, archivedAt: null, winPoints: 3, drawPoints: 1, lossPoints: 0 };
  batch.set(home.collection("tournaments").doc("cup"), { ...tournament, name: "Winter Cup", gameIds: ["game-8", "game-5"], status: "Active", format: "single-elimination", createdAt: Timestamp.fromMillis(now - 5 * 86_400_000), matches: [
    { id: "r1m1", round: 1, label: "Round 1 · Match 1", playerIds: [ids[0], ids[3]], sourceMatchIds: [], nextMatchId: "r2m1", status: "completed", scores: { [ids[0]!]: 42, [ids[3]!]: 51 }, winnerId: ids[3] },
    { id: "r1m2", round: 1, label: "Round 1 · Match 2", playerIds: [ids[1], ids[2]], sourceMatchIds: [], nextMatchId: "r2m1", status: "pending", scores: {}, winnerId: null },
    { id: "r2m1", round: 2, label: "Final", playerIds: [ids[3]], sourceMatchIds: ["r1m1", "r1m2"], status: "waiting", scores: {}, winnerId: null },
  ] });
  batch.set(home.collection("tournaments").doc("summer"), { ...tournament, name: "Summer League", gameIds: ["game-0"], status: "Completed", format: "leaderboard", matches: [], createdAt: at, completedAt: at, championPlayerIds: ["guest_ada"],
    finalStandings: tournament.playerNames.map((name, index) => ({ playerId: ids[index], name, plays: 6, wins: [1, 3, 2, 0][index], winRate: [17, 50, 33, 0][index] })).sort((a, b) => b.wins! - a.wins!) });
  const doubles = STARTERS.find((starter) => starter.id === "multiplier")!.settings;
  const saved = { createdBy: OWNER, createdAt: at, updatedBy: OWNER, updatedAt: at };
  batch.set(home.collection("scoreTemplates").doc("cinder"), { ...saved, name: "Salt & Cinder, house rules", gameId: "game-10", settings: { ...doubles, target: 200, roundName: "Hand" }, archivedAt: null });
  batch.set(home.collection("scoreTemplates").doc("kettle"), { ...saved, name: "Kettle dice sheet", gameId: "game-12", settings: STARTERS.find((starter) => starter.id === "dice")!.settings, archivedAt: null });
  const table = PLAYERS.slice(0, 4).map(([id, name]) => ({ key: id, playerId: id, name }));
  batch.set(home.collection("liveScores").doc("00000000-0000-4000-8000-000000000001"), { ...saved, status: "playing", gameId: "game-10", saveId: "00000000-0000-4000-8000-0000000000aa", game: {
    gameId: "game-10", settings: { ...doubles, target: 200, roundName: "Hand" }, players: table, seats: seatPlayers("players", table), end: {}, startedAt: new Date(now - 2 * 86_400_000).toISOString(), playedMinutes: 34, resumedAt: null,
    rounds: [[42, 18, 30, 25], [20, 55, 35, 10], [15, 40, 0, 60]].map((points, index) => ({ id: `r${index + 1}`, multiplier: 1, cells: { points: Object.fromEntries(points.map((value, seat) => [ids[seat]!, value])), out: { [ids[index]!]: true }, double: index === 1 ? { [ids[1]!]: true } : {}, left: { [ids[3]!]: index + 1 } } })),
  } });
  await batch.commit();
  console.log("Demo household ready.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
