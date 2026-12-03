# Opaque generaties voor een geobserveerde fontreeks

`font-generaties.mjs` is een onderzoekshelper naast het product. Hij begint
onbekend per eigenaarobject. Een volledige aangeleverde reeks vereist eerst
clear, daarna alle verwachte bytefonts en substituties in volgorde, met een
bevestigde terugkeer van iedere synchrone native aanroep. Bytebuffers worden
gekopieerd. Substituties verwijzen naar eerder teruggekeerde native ID’s;
een lijstpositie is geen font-ID. Aliassen zijn toegestaan.

De helper koppelt aan eigenaaridentiteit, aanvraagobject en een gekopieerd veilig
numeriek aanvraag-id. Een ander object met hetzelfde id geeft geen toegang.
Verandering van het id tijdens een vlucht weigert; een waargenomen id-wissel
kan een oude lease niet herleven. Alleen een volledig afgeronde reeks geeft
een opaque lease. Iedere nieuwe reeks, onbekende melding, onverwachte aanroep
of stop trekt die lease in. Een foutieve/gedeeltelijke/geneste reeks weigert.
Een oude **mutator** die pas na een nieuwere reeks voltooit trekt ook die
nieuwere lease conservatief in; de observer kan de raw-mutatievolgorde dan niet
meer bevestigen. Dubbele voltooiingen weigeren eveneens conservatief.

De caller moet bewijzen dat de aangeleverde lijst werkelijk volledig is en dat
de eigenaar/aanvraag bij de echte producer horen. Een delta als volledig
etiketteren wordt niet zelfstandig ontdekt. Ontbrekende/silent hooks of een
volledig ongemelde A-B-A worden niet opgespoord. Een actuele helperlease is
uitsluitend consistentie van de aangeleverde geobserveerde reeks, geen bewijs
van de volledige Rust-fontstaat, glyphomgeving, layout of framecommit.
`certified:false` blijft gelden. Geen SDK-/productwijziging of toelating.

37 nieuwe contractgevallen plus 171 bestaande modelgevallen zijn groen.
Acht aanvullende gevallen herhalen de SHA-gecontroleerde argumenten/resultaten
uit de eerdere native fontsetproef: volledige reeks, ontbrekende clear,
ontbrekende laatste registratie, andere byte, ander aanvraagobject, verkeerd
substitutiedoel, gewijzigd terugkeer-ID en intrekking door een volgende clear.
De volledige reeks accepteert de echte eerder opgenomen aliassen; de
negatieve varianten geven geen actuele lease.

Dit is **opgeslagen data met eigen owner-/aanvraagobjecten**. Er is in deze stap
geen nieuwe native of visuele proef uitgevoerd. Ook de 14 broncontracten,
31 protocoltests, volledige frontend-/Rust-suite, TypeScript, builds en overige
platform-/editie-/schema-/installer-/release-/CI-controles zijn niet herhaald.
De eerdere native bewijzen blijven aan hun eigen code en proefgrenzen gebonden.

```sh
node --test native/onderzoek/writer-layoutcyclus/*.test.mjs
python3 - <<'PY'
import json, subprocess
from pathlib import Path
v = json.loads(Path('docs/tests/2026-12-03-writer-fontgeneraties.json').read_text())
b = v['bewijsbron']
subprocess.run(['node', 'native/onderzoek/writer-fontgeneraties/herhalen.mjs', b['opname'], b['opname_sha256']], check=True)
PY
```

De opgeslagen opname moet beschikbaar zijn op het aangegeven lokale pad of uit
het eerdere [bewijsarchief](../../../docs/tests/2026-12-03-writer-native-fontset.tar.gz)
worden gelezen. De herhaler weigert andere opnamebytes. Zie het
[nieuwe verslag](../../../docs/tests/2026-12-03-writer-fontgeneraties.json) en
[modeltestlog](../../../docs/tests/2026-12-03-writer-fontgeneraties-model.txt).

Volgende stap: helper vóór de eigen volledige verversing in de native proef
injecteren, met echte managed eigenaar en oorspronkelijk workerrequest per
clear/register-aanroep. Daarna fout/gedeeltelijk/herstel en een echte volgende
fontquery/layoutpass toetsen. Geen producer-/paintguard versoepelen. Ernstige
Writer-invoer-/selectielag en daadwerkelijke framecertificering blijven open.
