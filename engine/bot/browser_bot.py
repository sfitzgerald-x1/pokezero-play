"""browser_bot.py: the model's decision in plain Python and numpy, with no JAX and no Node, for a browser (Pyodide) or
anywhere else. Lines in; the network's inputs out; the network's outputs to a choice.

It is the repository's own code put together, plus three small things that are not in it:
  1. glue: the repository's Python encoder takes the set-odds law's rows through a parameter, and its Python
     environment never passes them. Here they are passed (the law's own pure-Python fold over the owner's history).
  2. the six belief tokens (23 to 28), which the repository builds only in compiled code: here from the same rows.
  3. the dex and the random-battle sets, which the repository reads from a Showdown build with Node, come from
     kept copies of exactly what it read (no Node and no Showdown folder here).
The legal actions follow the bot's serving rule, not the encoder's: on a turn where it may be trapped, a switch is
allowed (and the engine chooses again if the simulator refuses it).

    bot = Bot(data_dir, empty_folder, network=file)   # once: about a second. The tables, and the network's file if
                                             #   it is given (a path, or its bytes), are held to the contract:
                                             #   one that is not the file the contract names is refused
    game = bot.begin(room, owner)            # a battle; owner is "p1" or "p2"
    todo = game.receive(lines)               # one message of the simulator's lines for the owner, requests included
                                             #   None: nothing to do;  "decide": run the network;  other text: send it
    d = game.decide()                        # {inputs, calc, legal, targets}: what the network reads, what may be done
    action, text = game.chosen(logits)       # the network's answer -> the choice to send ("move 2", "switch 4")
"""
import json, os, types
import numpy as np

F = np.float32
# What the simulator says when it refuses a switch because the active Pokémon turned out to be trapped. The bot's own
# reader drops the line (it is an answer to a choice, not part of the battle) and the bot chooses again among its moves.
TRAPPED = ("|error|[Unavailable choice] Can't switch: The active Pokémon is trapped",
           "|error|[Invalid choice] Can't switch: The active Pokémon is trapped")
NAMES = ('categorical_ids', 'numeric_features', 'token_type_ids', 'attention_mask', 'history_mask')
# What a server adds to a battle's room and the simulator never says. The bot's reader refuses them, so they are dropped.
ROOM_ONLY = frozenset((
    'message', 'init', 'title', 'j', 'J', 'join', 'l', 'L', 'leave', 'n', 'N', 'name', 'c', 'c:', 'chat', ':', 'raw', 'html',
    'uhtml', 'uhtmlchange', 'inactive', 'inactiveoff', 'deinit', 'noinit', 'badge', 'rated', 'notify', 'tempnotify',
    'tempnotifyoff', 'hidelines', 'unlink', 'bigerror', 'controlshtml', 'fieldhtml', 'debug', 'sentchoice', 'expire',
    'timer', 'askreg', 'nametaken', 'queryresponse', 'popup', 'pm', 'usercount', 'formats', 'updateuser',
    'updatesearch', 'updatechallenges', 'customgroups', 'challstr'))
TOKEN_TYPES = np.asarray((0,) + (1,) * 6 + (2,) * 6 + (3,) * 9 + (5,) + (7,) * 6, np.int32)


def _kept(data_dir, root):
    """The dex and the random-battle sets from their kept copies (data_dir), put where the code looks for them, so that
    nothing asks for Node or for a Showdown folder. `root` is any empty folder: it is only a name here."""
    from pathlib import Path
    from pokezero import dex, randbat
    root = Path(root); root.mkdir(parents=True, exist_ok=True); root = root.expanduser().resolve()
    dex._DEX_CACHE[root] = dex.showdown_dex_from_payload(json.load(open(os.path.join(data_dir, 'dex.json'))))
    source = randbat.Gen3RandbatSource.from_payload(json.load(open(os.path.join(data_dir, 'randbat-source.json'))))
    randbat._SOURCE_CACHE[(root, randbat._showdown_runtime_input_stamp(root))] = source
    return str(root)


class Bot:
    def __init__(self, data_dir, showdown_root, network=None):
        showdown_root = _kept(data_dir, showdown_root)
        from pokezero import local_showdown as LS, set_posterior_law as LAW, set_posterior_tables, damage_calc as dc, v5_calc_model as v5_layer
        from pokezero.category_vocab import CategoryVocabulary
        from pokezero.dex import load_showdown_dex_cached
        from pokezero.live_protocol_actor import ActorContract
        from pokezero.observation import ObservationFeatureMasks
        from pokezero.randbat import load_gen3_randbat_source_cached, canonical_gen3_randbat_species_id
        from pokezero.showdown import V4_REPLAY_OBSERVATION_SPEC
        c = json.load(open(os.path.join(data_dir, 'contract.json')))
        # THE PUBLISHED FORM of a contract names nothing that is not published. In place of the digests of the training
        # checkpoint and of its configuration it names the network FILE this bot is read with (`network_sha256`) and the
        # tables beside it (`tables_sha256`: each file by its own sha256). The tables are held to it here, before anything
        # is read from them; so is the network's file when it is given (`network`: a path, or the file's bytes), and
        # whoever loads the file without giving it here holds it to `network_sha256` themselves. The code's own
        # contract wants a sha256 where each of the two old digests stood: both are the network file's.
        self.network_sha256 = c.pop('network_sha256', None); tables = c.pop('tables_sha256', None)
        if self.network_sha256 is not None:
            import hashlib
            if not tables or 'vocabulary.json' not in tables or 'calc-tables.npz' not in tables:
                raise RuntimeError('the contract names a network and not the tables that go with it')
            for name, want in sorted(tables.items()):
                with open(os.path.join(data_dir, name), 'rb') as f: got = hashlib.sha256(f.read()).hexdigest()
                if got != want: raise RuntimeError(f'{name} is not the file this model\'s contract names')
            if network is not None:
                if not isinstance(network, (bytes, bytearray, memoryview)):
                    with open(network, 'rb') as f: network = f.read()
                if hashlib.sha256(network).hexdigest() != self.network_sha256: raise RuntimeError('the network is not the file this model\'s contract names')
            c['checkpoint_sha256'] = c['model_config_sha256'] = self.network_sha256
        elif network is not None:
            raise RuntimeError('this contract names no network file, so none can be held to it')
        c['feature_masks'] = tuple(tuple(kv) for kv in c['feature_masks'])
        self.contract = ActorContract(**c)
        v = json.load(open(os.path.join(data_dir, 'vocabulary.json')))
        vocabulary = CategoryVocabulary(tuple(v['tokens']), v['oov_buckets'], v['aliases'])
        masks = self.contract.encoder_masks(); masks['opponent_tendency_stats_block'] = masks.pop('stats_block')
        self.config = LS.LocalShowdownConfig(showdown_root=str(showdown_root), node_binary='node', observation_spec=V4_REPLAY_OBSERVATION_SPEC,
                                             feature_masks=ObservationFeatureMasks(**masks), category_vocab=vocabulary, set_belief_source=True)
        self.source = load_gen3_randbat_source_cached(str(showdown_root)); self.dex = load_showdown_dex_cached(str(showdown_root))
        if self.source.metadata.source_hash != self.contract.belief_set_source_hash:
            raise RuntimeError('the random-battle sets are not the ones this model was trained with')
        self.prior = set_posterior_tables.k1_prior(self.source)
        with np.load(os.path.join(data_dir, 'calc-tables.npz')) as z:
            self.tables = {k: z[k] for k in z.files}
        self.ops = dc.NumpyOps(); self.features_of = v5_layer.features_of
        self.LAW, self.species_id, self.LS = LAW, canonical_gen3_randbat_species_id, LS
        # glue 1: hand the law's rows to the encoder
        self._rows = None; self._state = None
        if not getattr(LS.normalize_for_player, '_with_law', False):
            inner = LS.normalize_for_player
            def with_law(replay, **kw):
                rows = Bot._current_rows
                if rows is not None and kw.get('set_posterior_law_rows') is None: kw['set_posterior_law_rows'] = rows
                Bot._current_state = inner(replay, **kw)
                return Bot._current_state
            with_law._with_law = True
            LS.normalize_for_player = with_law

    _current_rows = None
    _current_state = None

    def begin(self, room, owner, stream_id=1):
        return Game(self, room, owner, stream_id)

    # glue 2: the six belief tokens
    def _lanes(self, selected, score, uniform):
        LAW = self.LAW
        selected = np.asarray(selected, bool); score = np.asarray(score, np.int64)
        if uniform: return np.where(selected, F(1) / F(max(1, int(selected.sum()))), F(0)).astype(F)
        top = score[selected].max(); d = np.maximum(np.where(selected, score - top, -LAW.FLOOR), -LAW.FLOOR)
        e = np.where(selected, np.exp((d.astype(F) / F(LAW.Q)).astype(np.float64)).astype(F), F(0)).astype(F)
        total = F(0)
        for x in e: total = F(total + x)
        return (e / max(total, np.finfo(F).tiny)).astype(F)

    def tail(self, rows, opponents, present):
        LAW = self.LAW; law = self.contract.set_posterior_law
        out = np.zeros((6, 132), F); out[:, 130] = F(LAW.UNKNOWN_SPECIES) / F(3)
        for slot, species in enumerate(opponents[:6]):
            if not present[slot]: continue
            key = self.species_id(species); row = rows['rows'].get(key); prior = self.prior.get(key)
            if row is None or prior is None: continue
            logp = LAW.logp_row(prior); n = len(prior); support = [bool(b) for b in row['support']]
            score = [(logp[v] or 0) + (row['loglik'][v] if law == 3 else 0) for v in range(n)]
            reason = int(row['reason'])
            out[slot, :n] = self._lanes(support, score, reason == LAW.INCONSISTENT)
            if reason not in (LAW.UNKNOWN_SPECIES, LAW.NO_SOURCE):
                out[slot, 64:64 + n] = np.asarray(LAW.p1_lanes(prior), F); out[slot, 128] = F(LAW.valid_count(prior)) / F(64)
            out[slot, 129] = F(sum(support)) / F(64); out[slot, 130] = F(reason) / F(3); out[slot, 131] = F(bool(row['conflict']))
        return out


class Game:
    def __init__(self, bot, room, owner, stream_id):
        from pokezero.live_protocol_actor import PythonBackend
        from pokezero.set_posterior_law_fold import HostFold
        self.bot, self.room, self.owner = bot, room, owner
        self.backend = PythonBackend(bot.contract, config=bot.config, battle_id=room, owner=owner, stream_id=stream_id)
        self.fold = HostFold(source=bot.source, dex=bot.dex, prior=bot.prior, owner=owner, law=bot.contract.set_posterior_law)
        self.history = []; self.request = None; self.targets = None; self.legal = None; self.logits = None
        self.requests = 0; self.decided = 0   # requests received; the count at the last one answered
        self.tentative = False                # the choice sent was a switch on a turn where the bot may be trapped
        self.again = None                     # (choice, requests) after such a switch was refused: sent at the next request
        self.players = set(); self.over = False; self.turn = 0

    def receive(self, lines):
        """One message of lines for the owner, as the simulator (or a server) sends them. The same steps, in the same
        order, as the bot on a server takes. Returns None (nothing to do), 'decide' (run the network on decide(), then
        chosen()), or the text of a choice to send at once (a refused switch chosen again)."""
        from pokezero.live_protocol_actor import _actionable, _packet, _terminal
        feed = []; refused = False; before = self.requests
        for line in lines:
            if not line.startswith('|'): continue
            parts = line.split('|'); kind = parts[1] if len(parts) > 1 else ''
            if kind in ROOM_ONLY: continue
            if kind == 'request':
                payload = json.loads(line[len('|request|'):]); payload.pop('rqid', None)   # a server's number, not the simulator's
                line = '|request|' + json.dumps(payload, separators=(',', ':'), ensure_ascii=False)
                self.requests += 1
            elif kind == 'error':
                if line in TRAPPED and self.tentative: refused = True
                continue
            elif kind == 'turn' and len(parts) > 2 and parts[2].isdigit(): self.turn = int(parts[2])
            elif kind == 'player':   # each side is named once; a server repeats the line when a connection comes back
                side = parts[2] if len(parts) > 2 else ''
                if len(parts) < 4 or not parts[3].strip() or side in self.players: continue
                self.players.add(side)
            feed.append(line)
        if self.over: return None
        end = next((i for i, line in enumerate(feed) if _terminal(line)), None)
        if end is not None: feed = feed[:end + 1] + [line for line in feed[end + 1:] if line == '|']
        if refused:   # chosen again among the moves of the same decision, before the refusal's new request is read
            self.tentative = False; self.again = (self.retry(self.logits), before)
        self.feed(feed)
        if end is not None: self.over = True; return None
        if self.request is None or self.requests == self.decided or not _actionable(_packet(self.request, self.owner)): return None
        if self.again is not None and self.requests > self.again[1]:
            choice, self.again = self.again[0], None; self.decided = self.requests
            return choice
        return 'decide'

    def chosen(self, logits):
        """The network's nine ratings -> (action, the choice to send). Greedy over what the bot may do."""
        self.logits = np.asarray(logits, np.float32).reshape(-1)[:9].copy()
        action = pick(self.logits, self.legal); choice = self.choice(action); self.decided = self.requests
        active = (json.loads(self.request[len('|request|'):]).get('active') or [{}])[0]
        self.tentative = choice.startswith('switch ') and active.get('maybeTrapped') is True and active.get('trapped') is not True
        self.action = action
        return action, choice

    def options(self):
        """What the bot could do at the decision just made, for showing after the battle: each legal action by name, the
        network's probability for it (its ratings over the legal actions, as a softmax), and which one it played.
        Returns (options, index of the one chosen, whether it was a forced switch)."""
        request = json.loads(self.request[len('|request|'):])
        ratings = self.logits.astype(np.float64); top = ratings[self.legal].max()
        weight = np.where(self.legal, np.exp(ratings - top), 0.0); p = weight / weight.sum()
        moves = (request.get('active') or [{}])[0].get('moves') or []
        out = []; self.option_of = {}
        for a in range(9):
            if not self.legal[a]: continue
            if a < 4: kind, name = 'move', (moves[a].get('move') if a < len(moves) else f'Move {a + 1}')
            else: kind, name = 'switch', request['side']['pokemon'][self.targets[a - 4]]['details'].split(',')[0]
            self.option_of[a] = len(out); out.append(dict(kind=kind, name=name, p=round(float(p[a]), 4)))
        return out, self.option_of[self.action], bool(request.get('forceSwitch'))

    def feed(self, lines):
        lines = tuple(line for line in lines if line not in TRAPPED)
        if not lines: return
        Bot._current_rows = None
        self.backend.ingest(lines)
        for line in lines:
            if line.startswith('|request|'): self.request = line
            else: self.history.append(line)

    def decide(self):
        """The network's inputs for the request that stands, the calculator's features, and what the bot may do."""
        from pokezero.live_protocol_actor import _packet, _request_targets
        from pokezero.showdown import _legal_action_mask
        bot = self.bot
        packet = _packet(self.request, self.owner)
        self.history.append('|request|' + json.dumps(json.loads(self.request[len('|request|'):]), separators=(',', ':')))
        Bot._current_rows = rows = self.fold.state(tuple(self.history))
        try:
            observation, targets = self.backend.encode(types.SimpleNamespace(own_request_line=self.request))
            state = Bot._current_state
        finally:
            Bot._current_rows = None
        cats = np.asarray(observation.categorical_ids).reshape(-1, 23, 41)[-1].astype(np.int32)
        nums = np.asarray(observation.numeric_features).reshape(-1, 23, 132)[-1].astype(F)
        attn = np.asarray(observation.attention_mask).reshape(-1, 23)[-1].astype(bool)
        tail = bot.tail(rows, [m.species for m in state.opponent_team], attn[7:13])
        self.state = state
        inputs = dict(categorical_ids=np.concatenate([cats, cats[7:13]])[None, None], numeric_features=np.concatenate([nums, tail])[None, None],
                      token_type_ids=TOKEN_TYPES[None, None], attention_mask=np.concatenate([attn, np.ones(6, bool)])[None, None], history_mask=np.ones((1, 1), bool))
        calc = bot.features_of(inputs['categorical_ids'][:, 0], inputs['numeric_features'][:, 0], bot.tables, bot.ops)
        self.targets = tuple(_request_targets(packet))
        self.legal = legal = np.asarray(_legal_action_mask(packet, allow_maybe_trapped=True), bool)   # the bot's rule
        return dict(inputs=inputs, calc=calc, legal=legal, targets=self.targets)

    def choice(self, action):
        action = int(action)
        return f'move {action + 1}' if action < 4 else f'switch {self.targets[action - 4] + 1}'

    def retry(self, logits):
        """The refused switch chosen again among the moves of the same decision (the same outputs, nothing run again)."""
        moves = self.legal.copy(); moves[4:] = False
        self.action = pick(logits, moves)
        return self.choice(self.action)


def calc_leaves(calc):
    """The calculator's features as the network's graph takes them: a flat list, in the order of the dictionary's sorted
    keys (how the exported graph's extra inputs calc0, calc1, ... are numbered)."""
    out = []
    def walk(x):
        if isinstance(x, dict):
            for k in sorted(x): walk(x[k])
        elif isinstance(x, (list, tuple)):
            for v in x: walk(v)
        elif x is not None: out.append(np.asarray(x))
    walk(calc)
    return out


def pick(logits, legal):
    """Greedy: the highest-rated legal action (the bot draws nothing at random)."""
    logits = np.asarray(logits, np.float32).reshape(-1)[:9]
    return int(np.where(np.asarray(legal, bool), logits, -np.inf).argmax())
