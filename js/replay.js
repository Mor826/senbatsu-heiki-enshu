// 地方放送・武芸祭中継リプレイ解説エンジン（複合イベント対応・★勝負の分岐点・拝礼後コメント）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Replay = (function () {
  const { Config, Data } = window.Senbatsu;

  // 全刻の中で評価値変動が最大だった「★勝負の分岐点」インデックスを算出
  function findTurningPointIndex(history) {
    if (!history || history.length < 3) return -1;
    let bestIdx = -1;
    let bestDiff = 0;
    for (let i = 1; i < history.length - 1; i++) {
      const diff = Math.abs((history[i].evalRed || 50) - (history[i - 1].evalRed || 50));
      if (diff > bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    return bestDiff >= 5 ? bestIdx : -1;
  }

  // 指定刻のスナップショットから、実況（水野アナ）＆解説（高瀬）の掛け合いを生成（最大2トピック複合対応）
  function buildCommentary(history, index, turningPointIdx, role) {
    const snap = history[index];
    const prev = index > 0 ? history[index - 1] : null;
    if (!snap) return [];

    const lines = [];
    const evalDiff = prev ? snap.evalRed - prev.evalRed : 0;
    const isTP = turningPointIdx > 0 && index === turningPointIdx;
    const isFrontline = role === 'right' || role === 'left';

    const schoolShort = Data.ACTIVE_SCHOOL ? Data.ACTIVE_SCHOOL.shortName : '白軍';
    const deployTurns = (Data.ACTIVE_ROUND === 3) ? 3 : 2;

    if (snap.stage === 'deploy_start') {
      lines.push({
        speaker: 'mizuno',
        text: `横浜地方放送・武芸祭特番！『${Data.MATCH_INFO.title}』${Data.MATCH_INFO.mapName}、横浜伝習所 vs ${schoolShort}、両軍とも本陣帯へ集結完了です！`
      });
      lines.push({
        speaker: 'takase',
        text: `よろしくお願いします！防音隔室の中の次郎たちはまだ敵影ゼロ、完全に五里霧中の状態です。ここから${deployTurns}刻の初期布陣で両軍がどう展開するか、見ものですよ！`
      });
      return lines;
    }

    if (snap.stage === 'deploy_done') {
      const ent = snap.entrenchedUnits || [];
      const entMsg = ent.length
        ? `さらに余裕をもって着陣した${ent.slice(0, 2).map((e) => `${e.short}(${e.hex})`).join('・')}らが速攻で【野戦築城】を固めました！`
        : '';
      lines.push({
        speaker: 'mizuno',
        text: `初期布陣の${deployTurns}刻が完了！両軍が一斉に${Data.MATCH_INFO.mapName}の要衝へ展開しました！${entMsg}いよいよ本戦・第一刻です！`
      });
      lines.push({
        speaker: 'takase',
        text: ent.length
          ? `おおっ、速攻到着して野戦築城を始めましたね！これは堅固な防御になりそうですよ！横浜も${schoolShort}もまだ相手の配置を知らないまま、手探りで本戦へ突入します！`
          : `おおっ、中央電子沙盤で見ると両軍の狙いが丸見えですね！横浜も${schoolShort}もまだ相手の主力が北か南か知らないまま、手探りで本戦へ突入しますよ！`
      });
      return lines;
    }

    if (snap.resultType) {
      if (snap.resultType === 'RESIGN_HONOR') {
        lines.push({
          speaker: 'mizuno',
          text: 'あっ！紅軍・本営隔室で総大将が軍扇を静かに盤上へ伏せました！競技規定第七条『軍扇の伏せ』により終戦です！'
        });
        lines.push({
          speaker: 'takase',
          text: 'お見事な引き際です！前線を無益な玉砕に晒さず、兵站と残存兵を見極めた『徳ある投了』ですね。……さあ、両軍十名が防音隔室から出て、中央沙盤前で拝礼に入ります！'
        });
        lines.push({
          speaker: 'ayane',
          text: '【拝礼後】「次郎、立派な決断だったわ。この悔しさは次の本戦で返しましょう！」'
        });
        return lines;
      }
      const redWon = snap.resultType.startsWith('WIN_');
      lines.push({
        speaker: 'mizuno',
        text: redWon
          ? `ここで終戦の銅鑼！武州横浜伝習所付属（紅軍）、${schoolShort}を下し見事な勝利を収めました！（最終評価値：紅軍 ${snap.evalRed}%）`
          : `ここで終戦の銅鑼！${schoolShort}（白軍）が粘り勝ちを収めました！（最終評価値：紅軍 ${snap.evalRed}%）`
      });
      const rengaTease = isFrontline
        ? ' しかも拝礼後の終戦の連歌、綾音総大将の雅な句に会場から拍手が起きましたね！次郎、あとで先輩に和歌の稽古をつけてもらったほうがいいですよ！'
        : ' ……ところで拝礼後の終戦の連歌、次郎の句だけ急に素朴すぎませんでした？国司元服の和歌試験、あれで大丈夫かなあ（笑）';
      lines.push({
        speaker: 'takase',
        text:
          (redWon
            ? isFrontline
              ? `いやあ熱い一戦でした！綾音総大将・${role === 'right' ? '楓' : '鉄平'}参謀長・算助の本営と、${role === 'right' ? '右翼' : '左翼'}陣幕を任された次郎の連携が見事でしたね！`
              : 'いやあ熱い一戦でした！防音室の中から連絡線と小荷駄を捌き切った次郎・綾音先輩・算助、そして前線の楓・鉄平の踏ん張りが光りましたね！'
            : '惜しかったですね紅軍！防音隔室の中だと報告遅延と敵騎兵の裏取りが本当に怖いんです。でも両軍とも堂々たる拝礼、素晴らしい名勝負でした！') +
          rengaTease
      });
      lines.push({
        speaker: isFrontline ? 'ayane' : redWon ? 'kaede' : 'teppei',
        text: isFrontline
          ? redWon
            ? `【拝礼後】「やったわね次郎！壁の向こうからでも、あなたの${role === 'right' ? '右翼' : '左翼'}の踏ん張りはしっかり伝わっていたわ！」`
            : '【拝礼後】「ごめんね次郎、本営からの電文が少し遅れたわね……。次は絶対に噛み合わせて勝ちましょう！」'
          : redWon
            ? '【拝礼後】「やったね総大将！壁の向こうでヒヤヒヤしてたけど、40文字ちゃんと届いてたよ！」'
            : '【拝礼後】「……次は絶対に高台と連絡線を抜かせない。もう一度、中央沙盤で検算しよう、次郎。」'
      });
      // 決勝戦は対戦校総大将の拝礼後コメントも放送席テロップへ並べる
      if (Data.ACTIVE_ROUND === 3 && Data.ACTIVE_SCHOOL && Data.ACTIVE_SCHOOL.ceremonyQuotes) {
        const q = Data.ACTIVE_SCHOOL.ceremonyQuotes;
        lines.push({
          speaker: Data.ACTIVE_SCHOOL.id,
          text: `【拝礼後・相手総大将】${redWon ? q.redWon : q.redLost}`
        });
      }
      return lines;
    }

    // 重要トピックを収集（最大2件まで組み合わせて取りこぼしを防止）
    const events = [];

    if (snap.convoyAmbush && snap.convoyAmbush.length) {
      const amb = snap.convoyAmbush[0];
      if (amb.side === 'red') {
        const raiderTxt = /^白軍/.test(amb.raiderName || '') ? amb.raiderName : `白軍の${amb.raiderName}`;
        const convoyTxt = /^紅/.test(amb.convoyLabel || '') ? amb.convoyLabel : `紅軍の${amb.convoyLabel}`;
        events.push({
          priority: 2,
          mizuno: `ああーっと！${amb.hex}付近で${raiderTxt}が、${convoyTxt}を待ち伏せ・撃破しました！`,
          takase: 'あちゃー！これ、防音室の中の算助はまだ気づいてないんですよね！到着予定刻を過ぎてから『小荷駄未着』で青ざめる顔が目に浮かびますよ……！'
        });
      } else {
        const isCav = /騎兵/.test(amb.raiderName || '');
        const wingHero =
          amb.raiderWing === 'hq'
            ? (role === 'hq' ? '本営の次郎' : '本営の綾音')
            : amb.raiderWing === 'left'
              ? (role === 'left' ? '左翼陣幕の次郎' : '鉄平')
              : role === 'right'
                ? '右翼陣幕の次郎'
                : '楓';
        const convoyTxt = /^白/.test(amb.convoyLabel || '') ? amb.convoyLabel : `白軍の${amb.convoyLabel}`;
        events.push({
          priority: 2,
          mizuno: `お見事！紅軍の${amb.raiderName}が敵後方${amb.hex}へ回り込み、${convoyTxt}を捕捉・撃破しました！`,
          takase: isCav
            ? `これはデカい一撃です！${wingHero}の騎兵運用、まさに横浜伝習所の真骨頂ですね。これで白軍前線は兵糧と弾薬が一気に苦しくなりますよ！`
            : `これはデカい一撃です！${wingHero}がうまく敵の補給路へ食い込みましたね。これで白軍前線は兵糧と弾薬が一気に苦しくなりますよ！`
        });
      }
    }

    const intercepted = (snap.telegramEvents || []).find((t) => t.status === 'intercepted');
    if (intercepted) {
      const wName =
        intercepted.wing === role
          ? `${role === 'right' ? '右翼' : '左翼'}陣幕の次郎`
          : intercepted.wing === 'right'
            ? '右翼（楓）'
            : '左翼（鉄平）';
      events.push({
        mizuno: `紅軍本営から${wName}への40文字電文「${intercepted.text}」が敵騎兵の連絡線遮断に阻まれ『伝令討死』です！`,
        takase: `うわあ、せっかくの指示が届かない！しかも${wName}側も連絡途絶を察知して緊急独断専行へ切り替えています！`
      });
    }

    if (snap.duskStarted) {
      events.push({
        mizuno: `第${snap.turn}刻、ついに陽が傾き審判長より『🌇 薄暮』が宣言されました！全隊の視界が-1となります！`,
        takase: '決勝終盤の薄暮ですね！ここから先は敵の影が一気に見えなくなります。本営への奇襲と連絡線の守りが勝負を分けますよ！'
      });
    }

    if (snap.forwardDepotEvents && snap.forwardDepotEvents.length) {
      const ev = snap.forwardDepotEvents[0];
      events.push({
        mizuno: `おおーっと！${ev.label}（${ev.hex}）の前進兵站所を${ev.newOwner === 'red' ? '紅軍（横浜）' : `白軍（${schoolShort}）`}が奪取しました！`,
        takase: 'これは大きい！前進兵站所を押さえると小荷駄の補給往復が一気に縮まりますからね、騎兵戦の価値が跳ね上がりますよ！'
      });
    }

    if (snap.enemyFlareUsed) {
      events.push({
        priority: 2,
        mizuno: `白軍・${snap.enemyFlareUsed.school}の総大将・${snap.enemyFlareUsed.commander}が非常信号の狼煙『${snap.enemyFlareUsed.short}』を上げました！`,
        takase: 'おおっ、相手も狼煙を切ってきましたか！防音室の中の次郎たちには「煙が上がった」ことしか分からないので、一気に緊張感が走りますね！'
      });
    }

    if (snap.weatherChangedTo) {
      const w = Config.WEATHERS[snap.weatherChangedTo];
      events.push({
        mizuno: `第${snap.turn}刻、ここで審判長が天候札『${w.icon} ${w.name}』を宣言しました！`,
        takase: `このタイミングで${w.name}ですか！ ${w.desc} 両軍の本営、一気に計算が狂いますよ！`
      });
    }

    if (snap.flareUsed) {
      events.push({
        mizuno: `紅軍本営から非常信号の狼煙『${snap.flareUsed.short}』が上がりました！`,
        takase: '虎の子の狼煙を切りましたか！連絡線を無視して一気に両翼へ意図を通す、思い切りのいい判断です！'
      });
    }

    if (snap.hqMoved) {
      const cell = Data.HEX_MAP[snap.hqHex];
      if (snap.hqMoveDir === 'retreat') {
        events.push({
          mizuno: `紅軍・総大将本営が${snap.hqHex}（${cell ? cell.label : ''}）へ下がり、後方防衛の陣形を取りました！`,
          takase: '堅実な一手ですね！無理に前へ出続けず、輜重庫（A3）の守りと連絡線の安全を優先した判断です！'
        });
      } else {
        events.push({
          mizuno: `おっと、紅軍・総大将本営が自ら${snap.hqHex}（${cell ? cell.label : ''}）へ親征移動しました！`,
          takase: '前線との距離を詰めて遅延を縮めつつ直視範囲を広げる狙いですね。輜重庫（A3）の守りが薄くならないか要注意ですよ！'
        });
      }
    }

    if (snap.autonomousNotes && snap.autonomousNotes.length) {
      const note = snap.autonomousNotes[0];
      const isPlayerAuto = isFrontline && /次郎/.test(note);
      events.push({
        priority: isPlayerAuto ? 10 : 3, // 前線プレイヤーの独断専行を最優先で実況＆解説
        mizuno: `紅軍前線が動きました！ ${note}`,
        takase: isPlayerAuto
          ? 'おおっ、防音陣幕の次郎が綾音総大将の命令枠を飛び出して独断専行！全責任を背負ったこの一手、吉と出るか凶と出るか！'
          : '出ました独断専行！防音隔室で隔離されているからこそ、前線侍大将の胆力が試される場面ですね！'
      });
    }

    // 部隊撃破（destroyed）がある場合は最優先の戦闘ドラマとして拾う
    const killEvent = (snap.combatHighlights || []).find((c) => c.destroyed);
    if (killEvent) {
      const killTakase = [
        `ついに${killEvent.defender}が戦線離脱！この1隊の差は終盤の連絡線と兵站に重く効いてきますよ！`,
        `${killEvent.attacker}（審判ダイス${killEvent.roll || '?'}）が見事にトドメを刺しました！評価値も大きく動きますね！`,
        `激しい消耗戦の末、${killEvent.defender}が力尽きました。防音隔室へこの一報が届いた瞬間、空気が一変するはずです！`
      ];
      const hitPhrase =
        killEvent.dmg < 12
          ? 'トドメの一撃を浴びせ、ついに撃破しました！'
          : `${killEvent.dmg}の痛打を浴びせ、ついに撃破しました！`;
      events.push({
        priority: 4,
        mizuno: `${killEvent.hex}で決定的瞬間！${killEvent.attacker}が${killEvent.defender}へ${hitPhrase}`,
        takase: killTakase[snap.turn % killTakase.length]
      });
    }

    // 審判団ダイスの大成功(95+)／大失敗(5-)ハイライト（放送席だけが見えている！複数バリエーション）
    const dramaticRoll = (snap.arbiterRolls || []).find(
      (r) => r.fought && (r.tag === 'CRIT' || r.tag === 'FUMBLE') && !(killEvent && killEvent.attacker === r.name && killEvent.roll === r.raw)
    );
    if (dramaticRoll) {
      if (dramaticRoll.tag === 'CRIT') {
        const critTakase = [
          'うわっ、ここで審判団のダイスが神がかりましたね！防音隔室の中の選手たちは「なんでこんなに効いたんだ！？」って首を傾げてるはずですよ！',
          `出目『${dramaticRoll.raw}』！地形とタイミングが完璧に噛み合った会心の一撃ですね、観客席もどよめいています！`,
          `審判団の秘匿ダイスで${dramaticRoll.short}が完全に先手を取りました！これぞ図上演習ならではの戦場の綾ですね！`,
          `なんと『${dramaticRoll.raw}』！${dramaticRoll.targetShort}側からすれば想定外の大損害、本営の計算が一気に狂いますよ！`
        ];
        events.push({
          mizuno: `おおーっと！審判団の秘匿ダイス、${dramaticRoll.name}に出目『${dramaticRoll.raw}』の大成功！先手を取って${dramaticRoll.targetShort}へ${dramaticRoll.dmg}の痛打です！`,
          takase: critTakase[snap.turn % critTakase.length]
        });
      } else {
        const fumbleTakase = [
          'うわあ、よりによってこの局面で一桁ダイス！兵棋演習は実力だけでなく、こういう戦場の綾も織り込まないといけないんですよね……！',
          `出目『${dramaticRoll.raw}』の痛恨ファンブル！${dramaticRoll.short}、せっかくの好機を完全に逃してしまいました！`
        ];
        events.push({
          mizuno: `なんと！審判団の秘匿ダイス、${dramaticRoll.name}に痛恨の出目『${dramaticRoll.raw}』の大失敗（ファンブル）！攻撃が完全に空振りしました！`,
          takase: fumbleTakase[snap.turn % fumbleTakase.length]
        });
      }
    }

    // 激戦ハイライト（撃破・審判団ダイスイベントで既に拾った同一攻撃の重複を除外）
    const nonDupCombats = (snap.combatHighlights || []).filter(
      (c) =>
        !(killEvent && c === killEvent) &&
        !(dramaticRoll && c.attacker === dramaticRoll.name && c.roll === dramaticRoll.raw)
    );
    if (nonDupCombats.length) {
      const c = nonDupCombats[0];
      const rollNote = c.roll ? `（審判ダイス${c.roll}）` : '';
      events.push({
        mizuno: `${c.hex}で激戦！${c.attacker}${rollNote}が先手を取り、${c.defender}へ${c.dmg}の大損害を与えています！`,
        takase:
          evalDiff >= 6
            ? snap.evalRed <= 46
              ? `紅軍が盛り返しました（紅軍 ${snap.evalRed}%）！まだ白軍優勢ですが反撃の狼煙ですね！`
              : `評価値バーが一気に紅軍へ傾きました（${snap.evalRed}%）！地形と兵科の噛み合わせがバッチリでしたね！`
            : evalDiff <= -6
              ? snap.evalRed >= 54
                ? `白軍が猛追！紅軍のリードが一気に縮まりました（紅軍 ${snap.evalRed}%）、まだ優勢ですが油断禁物です！`
                : `評価値バーが白軍側へ大きく振れました（紅軍 ${snap.evalRed}%）！紅軍本営、立て直しが必要です！`
              : snap.evalRed >= 65
                ? `紅軍が大きく主導権を握っています（評価値 ${snap.evalRed}%）！このまま押し切れるか注目ですね！`
                : snap.evalRed <= 35
                  ? `白軍が優勢を保っています（紅軍 ${snap.evalRed}%）！紅軍、反撃の糸口が欲しいところです！`
                  : `一進一退の攻防です！現在、紅軍の評価値は ${snap.evalRed}% です！`
      });
    }

    if (events.length) {
      // 優先度（前線プレイヤーの独断専行・撃破など）でソートして取りこぼしを防止
      events.sort((a, b) => (b.priority || 1) - (a.priority || 1));
      const primary = events[0];
      const secondary = events[1];
      lines.push({
        speaker: 'mizuno',
        text: secondary ? `${primary.mizuno} さらに同刻、${secondary.mizuno}` : primary.mizuno
      });
      const takaseMain = isTP
        ? `★視聴者の皆さん、ここが今日の最大の分岐点でしたね！ ${primary.takase}`
        : primary.takase;
      // 激動ターンでは宗一郎も2つ目の重大イベント（独断・撃破・小荷駄襲撃等）に一言添える
      const takaseFull =
        secondary && (secondary.priority || 1) >= 2 && secondary.takase !== primary.takase
          ? `${takaseMain} しかも同刻、${secondary.takase}`
          : takaseMain;
      lines.push({
        speaker: 'takase',
        text: takaseFull
      });

      // 隔室マイク（事後公開）：その刻の局面に応じた仲間5人（次郎・綾音・算助・楓・鉄平）の思い・決意を1行添える
      const roomVoice = pickRoomMicVoice(snap, role, isTP, killEvent);
      if (roomVoice) {
        lines.push(roomVoice);
      }
    } else {
      const whiteCavAlive = (snap.whiteUnits || []).some((u) => u.unitType === 'cavalry' && u.strength > 0);
      lines.push({
        speaker: 'mizuno',
        text: `第${snap.turn}刻終了。現在の中央電子沙盤評価値は、紅軍 ${snap.evalRed}% 対 白軍 ${100 - snap.evalRed}% です。`
      });
      lines.push({
        speaker: 'takase',
        text:
          (isTP ? '★ここがじわじわ効いた勝負所でしたね！ ' : '') +
          (snap.evalRed >= 60
            ? whiteCavAlive
              ? '紅軍が要衝と兵站の主導権を握りつつありますね。あとは敵騎兵の裏取りにさえ気をつければ盤石です！'
              : '紅軍が要衝と兵站の主導権を握っています！敵の機動戦力もすでに潰していますし、このまま押し切れそうですね！'
            : snap.evalRed <= 40
              ? '白軍の圧力がじわじわ効いていますね。紅軍は小荷駄のタイミングと、本営の位置取りで流れを変えたいところです！'
              : '両軍とも手堅い布陣です。防音隔室の中の選手たち、今ごろ40文字の電文を必死に推敲している頃でしょうね！')
      });
    }

    return lines;
  }

  // 放送中継リプレイ専用：「防音隔室マイク（事後公開）」——各メンバーの決意・心の声
  function pickRoomMicVoice(snap, role, isTP, killEvent) {
    const isFrontline = role === 'right' || role === 'left';
    if (snap.convoyAmbush && snap.convoyAmbush.length) {
      const amb = snap.convoyAmbush[0];
      if (amb.side === 'red') {
        return { speaker: 'kuroki', text: '【隔室マイク・事後公開】「……おかしい、小荷駄の到着予定刻を過ぎている。まさか連絡線上で待ち伏せされたのか！？」' };
      }
      return {
        speaker: role === 'right' ? 'jiro' : 'kaede',
        text:
          role === 'right'
            ? '【隔室マイク・事後公開】「よしっ、敵の小荷駄を食ったぞ！これで向こうの前線は一気に干上がるはずだ！」'
            : '【隔室マイク・事後公開】「やったっ、敵の小荷駄を撃破！これで向こうの前線は一気に干上がるはずよ！」'
      };
    }
    if (snap.duskStarted) {
      return {
        speaker: 'jiro',
        text: '【隔室マイク・事後公開】「陽が落ちて視界が消える……。でも、壁の向こうのみんなを信じて、最後まで押し切るだけだ！」'
      };
    }
    if (snap.forwardDepotEvents && snap.forwardDepotEvents.length) {
      const ev = snap.forwardDepotEvents[0];
      return ev.newOwner === 'red'
        ? { speaker: 'kuroki', text: `【隔室マイク・事後公開】「${ev.label}を確保できた！算盤どおりだ、ここから補給往復が一気に縮まるぞ！」` }
        : { speaker: 'ayane', text: `【隔室マイク・事後公開】「${ev.label}を奪われたわね……落ち着いて。まだ立て直せる、焦らせないわよ！」` };
    }
    if (snap.enemyFlareUsed) {
      return {
        speaker: 'ayane',
        text: '【隔室マイク・事後公開】「敵陣に狼煙……！向こうの総大将も本気で仕掛けてきたわね。でも、私たちの連携なら受け切れる！」'
      };
    }
    if (snap.weatherChangedTo === 'wind') {
      return {
        speaker: 'kuroki',
        text: '【隔室マイク・事後公開】「強風札で伝令遅延が+1刻……！先読みして打電しないと間に合わない、頼むぞ早馬！」'
      };
    }
    if (snap.weatherChangedTo === 'fog' || snap.weatherChangedTo === 'rain') {
      return {
        speaker: 'teppei',
        text:
          snap.weatherChangedTo === 'fog'
            ? '【隔室マイク・事後公開】「濃霧で視界も射程も落ちたか……だが焦るな。測量図を信じて、左翼の砲列は一歩も引かん！」'
            : '【隔室マイク・事後公開】「豪雨で足元が重いな……こういう時こそ陣地と築城がモノを言う。どっしり構えて迎え撃つぞ。」'
      };
    }
    if (snap.autonomousNotes && snap.autonomousNotes.length && isFrontline && /次郎/.test(snap.autonomousNotes[0])) {
      return {
        speaker: 'jiro',
        text: '【隔室マイク・事後公開】「本営の返信を待てばこの好機を逃す……！全責任は俺が負う、ここで斬り込む！」'
      };
    }
    if (killEvent) {
      if (killEvent.attackerSide === 'red') {
        if (killEvent.attackerWing === 'left') {
          return { speaker: role === 'left' ? 'jiro' : 'teppei', text: '【隔室マイク・事後公開】「照準よし、捉えた！……やった、敵1隊を完全に沈黙させたぞ！」' };
        }
        return {
          speaker: role === 'right' ? 'jiro' : 'kaede',
          text:
            role === 'right'
              ? '【隔室マイク・事後公開】「突破口が開いたぞ！このまま勢いを殺さず押し切る！」'
              : '【隔室マイク・事後公開】「突破口が開いたわよ！このまま勢いを殺さず一気に押し切る！」'
        };
      }
      return { speaker: 'ayane', text: '【隔室マイク・事後公開】「くっ、味方1隊が抜かれたわね……。大丈夫、まだ戦線は崩れていない。私が本営から立て直す！」' };
    }
    if (snap.hqMoved && snap.hqMoveDir === 'forward') {
      return {
        speaker: isFrontline ? 'ayane' : 'jiro',
        text: '【隔室マイク・事後公開】「後ろで待っているだけじゃ届かない。本営ごと前へ出て、前線との遅延を縮める！」'
      };
    }
    if (isTP) {
      return {
        speaker: 'ayane',
        text: '【隔室マイク・事後公開】「ここが今日の勝負所よ……！みんな、防音室の壁を越えて繋ぐわよ！」'
      };
    }
    return null;
  }

  function exportDebugMarkdown(state) {
    const lines = [];
    lines.push(`# 選抜兵棋演習 会戦デバッグログ (${Config.VERSION})`);
    const roleInfo = Config.ROLES[state.role] || Config.ROLES.hq;
    lines.push(`- 担当ロール: ${roleInfo.label} / マップ: ${Data.MATCH_INFO.mapName} / 白軍棋風: ${state.truth.whiteDoctrineLabel || state.truth.whiteDoctrine}`);
    lines.push(`- 最終刻: ${state.turn}/${state.maxTurns} / 結果: ${state.ended ? `${state.resultTitle} (${state.resultType})` : '進行中'} / 最終評価値: 紅軍 ${state.lastEval}% / 徳: ${state.virtue}`);
    lines.push('');

    const hist = state.history || [];
    const tpIdx = findTurningPointIndex(hist);

    for (let i = 0; i < hist.length; i++) {
      const s = hist[i];
      const w = Config.WEATHERS[s.weather] || Config.WEATHERS.clear;
      const stageTag =
        s.stage === 'deploy_start' ? '開戦前集結' : s.stage === 'deploy_done' ? '初期布陣完了' : `第${s.turn}刻`;
      const tpTag = i === tpIdx ? ' ★勝負の分岐点' : '';
      lines.push(`## ${stageTag}${tpTag} | 天候:${w.name} | 評価値:紅${s.evalRed}% | 連絡線:右${s.locRightOk ? 'OK' : '遮断'}/左${s.locLeftOk ? 'OK' : '遮断'}`);
      const fmtUnit = (u) => `${u.short}@${u.hex}(兵${u.strength}/弾${u.ammo}/糧${u.food})`;
      lines.push(`- 紅軍: ${s.redUnits.filter((u) => u.strength > 0).map(fmtUnit).join(', ')}`);
      lines.push(`- 白軍: ${s.whiteUnits.filter((u) => u.strength > 0).map(fmtUnit).join(', ')}`);
      const activeConvoys = (s.convoys || []).filter((c) => c.status !== 'idle');
      if (activeConvoys.length) {
        lines.push(`- 小荷駄: ${activeConvoys.map((c) => `${c.label}[${c.status}@${c.hex}→${c.targetWing || '-'}]`).join(', ')}`);
      }
      if (s.hqMoved) lines.push(`- 移動本営: ${s.hqHex}へ移動(${s.hqMoveDir || 'lateral'})`);
      if (s.flareUsed) lines.push(`- 狼煙: ${s.flareUsed.short}`);
      if (s.weatherChangedTo) lines.push(`- 天候札発動: ${s.weatherChangedTo}`);
      for (const tg of s.telegramEvents || []) {
        lines.push(`- 電文[${tg.wing}/${tg.status}]: ${tg.text}`);
      }
      for (const rep of s.returnReports || []) {
        lines.push(`- 返電[${rep.from}/${rep.status}]: ${rep.text}`);
      }
      if (s.hqReaction) {
        lines.push(`- 本営AI反応: ${s.hqReaction}`);
      }
      for (const amb of s.convoyAmbush || []) {
        lines.push(`- 小荷駄襲撃: ${amb.raiderName} が ${amb.convoyLabel} を ${amb.hex} で撃破`);
      }
      for (const note of s.autonomousNotes || []) {
        lines.push(`- 独断: ${note}`);
      }
      for (const c of s.combatHighlights || []) {
        lines.push(`- 交戦: ${c.attacker}(出目${c.roll || '?'}) → ${c.defender}@${c.hex} (-${c.dmg}${c.destroyed ? ' 撃破' : ''})`);
      }
      if (s.arbiterRolls && s.arbiterRolls.length) {
        lines.push(
          `- 審判団ダイス(先攻順): ${s.arbiterRolls
            .map((r) => `${r.short}:${r.raw}(先攻${r.initiative}${r.fought ? `→${r.targetShort}-${r.dmg}` : ''})`)
            .join(' / ')}`
        );
      }
      const commentary = buildCommentary(hist, i, tpIdx, state.role);
      for (const cm of commentary) {
        const ch = Data.CHARACTERS[cm.speaker];
        const sc = Data.SCHOOLS && Data.SCHOOLS[cm.speaker];
        const who = ch ? ch.name : sc ? `${sc.shortName}・${sc.commander}` : cm.speaker;
        lines.push(`- 放送[${who}]: ${cm.text}`);
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  return {
    findTurningPointIndex,
    buildCommentary,
    exportDebugMarkdown
  };
})();
