# Poker Polacco

Il Poker Polacco nel browser, contro computer che conoscono le probabilità e imparano
chi bluffa, oppure contro agenti addestrati con l'apprendimento per rinforzo. Ognuno
vede solo le sue carte, ma si chiama su quelle di tutti: si rilancia o si dice
*dubito*. A destra c'è la scala delle 306 chiamate; col calcolatore acceso ogni
gradino si illumina con la probabilità che quella chiamata sia vera.

È la versione della casella 20 del calendario dell'Avvento 2026 (*Poker Polacco Pt. 2*),
che estende quella della casella 13.

![Anteprima](anteprima.png)

*Polish Poker (a liar's-poker card game) in the browser, against bots that compute
exact probabilities and learn who bluffs with Beta posteriors, or against
reinforcement-learning agents. The interface is in Italian.*

## Come si gioca

- All'inizio ognuno ha una carta. A turno si fa una chiamata più alta della
  precedente oppure si dice *dubito*.
- Le chiamate riguardano tutte le carte sul tavolo: «coppia di 6» è vera se tra tutti
  ci sono almeno due 6.
- Al *dubito* si scoprono le carte: se la chiamata è vera perde chi ha dubitato,
  altrimenti chi l'ha fatta. Chi perde riceve una carta in più e apre il giro dopo;
  alla quinta carta è fuori.
- Dal basso: carta alta, coppia, scala, doppia coppia, tris, full, poker, scala
  colore. Il colore non esiste e la doppia coppia batte la scala.

## Gli avversari

Si sceglie se giocare contro i **computer**, contro gli **agenti RL**, contro un
tavolo **misto** (metà e metà) o contro avversari **casuali**: ognuno è estratto a caso
tra agente RL e computer di qualsiasi livello, con una propensione al bluff a caso tra 0
e 60%. Chi sono lo si scopre a fine partita, accanto a quello che ne dicevano le Beta.

| computer | probabilità usata | dubita se la chiamata ha meno di |
|---|---|---|
| Principianti | esatta, date le sole carte in mano | 50% |
| Esperti | anche le chiamate altrui (peso fisso 0,1 ai bluff) | 50% |
| Campioni | anche le chiamate altrui (peso fisso) | 50% in due, 40% in tre, 30% in quattro, 20% da cinque in su |
| Bayesiani | anche le chiamate altrui, pesate con la Beta di chi le ha fatte | come i campioni |

Altrimenti rilanciano sulla chiamata più probabile tra quelle più alte (a parità, la
più alta). Con la probabilità scelta (mai, 15%, 30%, 50%) bluffano: chiamano la più
probabile tra quelle che le loro carte non sostengono.

**Che cos'è un bluff.** Una chiamata che nomina valori nuovi (non detti prima nel giro
da altri) senza che chi la fa abbia una carta di quei valori. Al *dubito* le carte si
scoprono e ogni chiamata viene etichettata: *bluff*, *coperta* o *appoggio* (nessun
valore nuovo).

**La Beta.** Per ogni giocatore, te compreso, si tiene una Beta(a, b) sulla frequenza
dei bluff: parte da Beta(1, 9) e a ogni giro si aggiunge 1 ad *a* per ogni bluff e 1
a *b* per ogni chiamata coperta. Il pannello *Chi bluffa?* mostra media, intervallo al
90% e densità. Con **Rivincita** si rigioca con gli stessi avversari e le stesse Beta.

**Gli agenti RL** vedono il tavolo come un bayesiano ma non hanno regole né
parametri: a ogni turno danno un punteggio a ogni mossa permessa (dubito e tutte le
chiamate più alte) con una rete neurale 32 → 64 → 32 → 1 e ne estraggono una con
probabilità proporzionale a exp(punteggio). La rete è addestrata con REINFORCE in
36 480 partite (codice nella cartella `codice/` della casella 20). I pesi sono in
`js/pesi_rl.js`.

## Il calcolatore

- **Solo le tue carte**: probabilità esatta. Le carte degli altri sono un
  sottoinsieme a caso di quelle che non vedi (ipergeometrica multivariata, con
  inclusione-esclusione sui semi per le scale colore).
- **Con le chiamate**: stima su 3000 mani simulate degli altri, pesate con
  0,1<sup>b</sup>, dove *b* è il numero di chiamate che la mano di chi le ha fatte non
  sostiene (chi chiama una carta di solito ce l'ha).
- **Con le chiamate**, nella versione bayesiana: ogni chiamata con valori nuovi pesa una
  mano simulata (1 − q)/p<sub>s</sub> se chi l'ha fatta la sostiene e q/(1 − p<sub>s</sub>)
  altrimenti, con q la media della sua Beta e p<sub>s</sub> la probabilità a priori che
  una sua mano la sostenga.
- Il consiglio del bayesiano, le quattro mosse più probabili per l'agente RL al tuo posto
  e i sei rilanci più probabili; un clic su un rilancio, o su un gradino della scala,
  lo prepara come chiamata.

## File

```
index.html      la pagina
style.css       lo stile
js/motore.js    carte, 306 chiamate, probabilità esatte e bayesiane, bluff, Beta,
                avversari e agente RL (funziona anche in Node: require("./js/motore.js"))
js/pesi_rl.js   i pesi della rete dell'agente RL
js/app.js       la partita e l'interfaccia
```

Nessuna dipendenza e nessun server: basta aprire `index.html`, oppure pubblicare la
cartella con GitHub Pages. Le statistiche delle partite restano nel browser
(`localStorage`).
