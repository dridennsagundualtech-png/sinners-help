/**
 * Checked reflections for Ask Scripture: for each situation in counsel-topics.ts, what each of its
 * verses says to the person, written to follow "Matthew 6:34 tells you that …", and a last
 * sentence to follow "Today, you can …". Used instead of the AI whenever a question matches a
 * situation, so most answers need no model and cannot go wrong. Keys are the verse keys in the
 * topic; src/test/counsel.test.ts checks every topic verse has a note. English, like Scripture.
 */

export interface TopicNotes {
  notes: Record<string, string>;
  today: string;
}

export const COUNSEL_NOTES: Record<string, TopicNotes> = {
  lust: {
    notes: {
      "1CO.6.18-20":
        "your body is a temple of the Holy Spirit, bought at a great price, so the wise way to fight impurity is to flee the occasion rather than argue with it.",
      "MAT.5.8":
        "a pure heart is a gift that lets you see God, and he gives it to those who keep asking.",
      "MAT.5.28":
        "purity begins in the eyes and the heart, so guarding what you look at is part of the battle, not a small detail.",
      "PSA.51.12":
        "a clean heart is something God creates in you; you can ask him for it in the words of David, who fell and was forgiven.",
      "1TH.4.3-5":
        "God's will for you is holiness, and he wants you to learn to master your desires with honor, not to be ruled by them.",
      "2TI.2.22":
        "running from temptation is not weakness, and that it helps to pursue faith and charity alongside friends who call on the Lord with a pure heart.",
      "JOB.31.1":
        "a firm decision about where your eyes will go, made before temptation comes, can protect you when it does.",
      "GAL.5.16":
        "walking by the Spirit, through prayer and the sacraments, is what loosens the grip of the flesh's desires.",
      "1CO.10.13":
        "God never lets you be tempted beyond your strength, and with every temptation he gives you a way to bear it.",
      "PHP.4.8":
        "filling your mind with what is true, chaste and lovely leaves less room for what drags you down.",
    },
    today:
      "go to Confession if you have fallen, ask St. Michael for protection, and pray the Sorrowful Mysteries, remembering that Jesus' mercy is greater than any sin.",
  },
  anger: {
    notes: {
      "EPH.4.26-27":
        "you may feel anger without sinning, but you should settle it before the day ends so it gives the devil no foothold.",
      "EPH.4.31-32":
        "God wants to take bitterness out of your heart and put kindness in its place, the same kindness he has shown you.",
      "JAS.1.19-20":
        "when anger rises you can listen first and speak slowly, because human anger does not bring about God's justice.",
      "PRO.15.1": "a gentle answer can calm a quarrel that a harsh word would only make worse.",
      "PRO.16.32":
        "ruling your own temper takes more strength than any show of force, and God counts it as a victory.",
      "COL.3.8":
        "anger, malice and harsh speech belong to the old life, and you can set them aside like old clothes.",
      "PSA.37.8": "you can let go of rage instead of copying the people who provoke you.",
      "MAT.5.22-24":
        "Jesus takes anger and insults seriously, and he asks you to seek reconciliation even before you bring your gift to the altar.",
    },
    today:
      "examine your conscience about your anger, ask the Holy Spirit for patience, and take the first step to make peace with anyone you have hurt.",
  },
  anxiety: {
    notes: {
      "MAT.6.25-27":
        "your Father feeds the birds and values you far more, and worrying cannot add a single hour to your life.",
      "MAT.6.33-34":
        "you only have to carry today; if you seek God first, he will take care of tomorrow.",
      "PHP.4.6-7":
        "you can turn each worry into a prayer, with thanksgiving, and God's peace will guard your heart and mind.",
      "1PE.5.7": "you can hand all your cares to God, because he cares for you.",
      "PSA.55.23":
        "when you cast your burden on the Lord, he will hold you up and not let you be shaken forever.",
      "ISA.41.10":
        "you do not face this alone: God is with you, he strengthens you and holds you up.",
      "JHN.14.1":
        "Jesus asks you not to let your heart be troubled, but to bring your trust to him.",
      "JHN.14.27":
        "Jesus gives you his own peace, which is deeper than anything the world can give or take away.",
    },
    today:
      "pray the Divine Mercy Chaplet or the Memorare, give God each worry by name, and do only today's duty, leaving tomorrow to him.",
  },
  abandoned: {
    notes: {
      "PSA.22.2":
        "you can tell God honestly that you feel forsaken; Jesus himself prayed these words on the Cross.",
      "ISA.49.15-16":
        "even if a mother could forget her child, God will never forget you; your name is written on his hands.",
      "HEB.13.5": "God has promised that he will never leave you or neglect you.",
      "DEU.31.6": "you can take courage, because the Lord goes with you and will not abandon you.",
      "PSA.27.10": "even if the people closest to you leave, the Lord will take you up.",
      "MAT.28.20": "Jesus is with you every day, to the end of time.",
      "PSA.34.19": "the Lord is especially near to you when your heart is troubled.",
      "JHN.14.18": "Jesus will not leave you an orphan; he comes to you.",
    },
    today:
      "tell Jesus plainly how alone you feel, pray the Memorare to Our Lady, and reach out to one person in your parish or family.",
  },
  forgive: {
    notes: {
      "MAT.6.14-15": "forgiving others opens your own heart to receive God's forgiveness.",
      "MAT.18.21-22":
        "forgiveness has no fixed limit; Jesus asks you to keep forgiving, again and again.",
      "COL.3.13": "you can forgive because the Lord has already forgiven you.",
      "EPH.4.32": "forgiveness is the kind and merciful way God himself has treated you in Christ.",
      "LUK.23.34":
        "Jesus forgave even the people who crucified him, and he can give you the grace to do the same.",
      "MRK.11.25":
        "when you pray, you can bring the person who hurt you to God and choose to let go of what you hold against them.",
      "ROM.12.19-21":
        "you can leave justice in God's hands and overcome the evil done to you with good.",
      "LUK.6.27-28":
        "praying for the person who hurt you is a real way to love them, even before your feelings change.",
    },
    today:
      "pray for the person who hurt you by name, pray the Divine Mercy Chaplet, and remember that forgiving does not mean pretending the hurt was nothing.",
  },
  dryness: {
    notes: {
      "PSA.63.2": "thirsting for God is itself a kind of prayer, even when you feel nothing.",
      "PSA.42.2-3":
        "longing for God when he seems far away is the prayer of the saints, not a sign that you have failed.",
      "LAM.3.25-26":
        "the Lord is good to those who wait for him, and waiting in silence is a good way to pray.",
      "ISA.40.31":
        "those who keep hoping in the Lord are given new strength, even when the road is long.",
      "ROM.8.26": "when you do not know how to pray, the Holy Spirit prays in you.",
      "MAT.26.41":
        "staying faithful to prayer when the flesh is tired is how the willing spirit grows stronger.",
      "PSA.13.1-2":
        "you can honestly ask God how long this will last; that question is itself a prayer.",
      "HOS.6.3": "God's coming is as sure as the dawn, even if it does not seem to come yet.",
    },
    today:
      "keep your usual time of prayer even if it feels empty, ask the Holy Spirit to pray in you, and pray the Luminous Mysteries slowly.",
  },
  guilt: {
    notes: {
      "1JN.1.9": "if you confess your sins, God is faithful to forgive them and to make you clean.",
      "PSA.103.8-12":
        "God is slow to anger and full of mercy, and he removes your sins as far as the east is from the west.",
      "ISA.1.18": "even sins as red as scarlet can be washed as white as snow.",
      "LUK.15.20-24":
        "the Father runs to meet you as soon as you turn back, and he celebrates your return instead of punishing you.",
      "ROM.8.1": "there is no condemnation for those who are in Christ Jesus.",
      "PSA.32.5": "when you stop hiding your sin and confess it, God forgives it.",
      "MIC.7.18-19": "God delights in mercy and throws your sins into the depths of the sea.",
      "2CO.5.17": "in Christ you are a new creation; the old has passed away.",
    },
    today:
      "go to Confession and hear the words of absolution, pray an Act of Contrition, and then believe that you are truly forgiven.",
  },
  despair: {
    notes: {
      "PSA.34.19":
        "the Lord is close to you when your heart is broken, and he saves the crushed in spirit.",
      "JER.29.11":
        "God's plans for you are for peace, not for harm, and he means to give you a future and a hope.",
      "ROM.15.13":
        "God is the God of hope, and he can fill you with joy and peace as you trust him.",
      "LAM.3.22-24":
        "God's mercies are not used up; they are new every morning, so you can wait for him.",
      "PSA.42.6":
        "you can speak to your own sad soul and tell it to hope in God, because you will praise him again.",
      "MAT.11.28-30":
        "Jesus invites you, tired and burdened as you are, to come to him and find rest.",
      "2CO.4.8-9":
        "you may be struck down without being destroyed, because God does not abandon you.",
      "ROM.5.5":
        "hope in God does not disappoint, because his love has been poured into your heart.",
    },
    today:
      "pray the Divine Mercy Chaplet and tell Jesus that you trust in him, even if only as a whisper, and talk to someone you trust about how you feel.",
  },
  grief: {
    notes: {
      "JHN.11.25-26":
        "Jesus is the Resurrection and the Life, and those who believe in him will live even though they die.",
      "1TH.4.12-13": "you may grieve, but not like those who have no hope.",
      "REV.21.4": "God will one day wipe away every tear, and death will be no more.",
      "MAT.5.5": "those who mourn are blessed, because God himself will comfort them.",
      "WIS.3.1-3": "the souls of the just are in the hand of God, and they are at peace.",
      "PSA.23.4": "even in the valley of the shadow of death, the Lord walks with you.",
      "2CO.1.3-4":
        "God is the Father of mercies and the God of all comfort, and he comforts you in your sorrow.",
      "JHN.14.2-3": "Jesus has gone to prepare a place for those he loves in his Father's house.",
    },
    today:
      "pray Eternal Rest for the one you lost, have a Mass offered for them, and let yourself weep before God, who weeps with you.",
  },
  fear: {
    notes: {
      "ISA.41.10": "you do not need to be afraid, because God is with you and will hold you up.",
      "JOS.1.9": "you can be strong and brave, because the Lord is with you wherever you go.",
      "PSA.27.1": "if the Lord is your light and your salvation, you do not need to fear anyone.",
      "2TI.1.7": "God has not given you a spirit of fear, but of strength, love and self-control.",
      "PSA.23.4": "even in the darkest valley you need fear no evil, because the Lord is with you.",
      "1JN.4.18": "God's perfect love drives out fear.",
      "MRK.4.39-40":
        "Jesus can calm the storm with a word, and he asks you to trust him in the middle of it.",
      "PSA.56.4-5": "when you are afraid, you can choose to put your trust in God.",
    },
    today:
      "pray the St. Michael prayer and the Memorare, and name your fear to God, asking him for courage for the next step only.",
  },
  temptation: {
    notes: {
      "1CO.10.13":
        "God will not let you be tempted beyond your strength, and he always gives you a way out.",
      "JAS.1.12-14":
        "temptation does not come from God; it rises from our own desires, and those who endure it receive the crown of life.",
      "MAT.26.41": "watching and praying is the way to stand firm, because the flesh is weak.",
      "HEB.2.18": "Jesus was tempted himself, so he is able to help you when you are tempted.",
      "HEB.4.15-16":
        "Jesus understands your weakness, so you can approach him with confidence to find mercy and help in time of need.",
      "GAL.5.1": "Christ has set you free, so you need not return to the slavery of a bad habit.",
      "ROM.6.12-14": "sin does not have to rule your body; you can offer yourself to God instead.",
      "1PE.5.8-9":
        "the devil prowls like a lion, so you can resist him by staying firm in faith, knowing others fight the same battle.",
    },
    today:
      "go to Confession, avoid the place or thing that leads you into this sin, and pray the St. Michael prayer when the temptation comes.",
  },
  pride: {
    notes: {
      "JAS.4.6-10":
        "God gives grace to the humble, and if you draw near to him, he will draw near to you.",
      "PRO.16.18": "pride goes before a fall, so humility is also a protection.",
      "LUK.14.11": "whoever humbles himself will be exalted by God.",
      "PHP.2.3-8":
        "Jesus, though he was God, humbled himself as a servant, and you can count others as more important than yourself.",
      "MAT.11.29":
        "you can learn from Jesus, who is gentle and humble of heart, and find rest for your soul.",
      "1PE.5.5-6": "if you humble yourself under God's hand, he will lift you up in due time.",
      "MIC.6.8": "what God asks of you is to act justly, love mercy and walk humbly with him.",
    },
    today:
      "examine your conscience for pride, do one hidden act of service, and pray the Joyful Mysteries with Mary, the humble handmaid of the Lord.",
  },
  envy: {
    notes: {
      "PRO.14.30": "a peaceful heart gives life, but envy eats away at you from within.",
      "JAS.3.16-17":
        "envy brings disorder, but the wisdom from above brings peace, gentleness and mercy.",
      "GAL.5.26": "you need not compare yourself with others or compete with them.",
      "1CO.13.4": "love is patient and kind, and it does not envy.",
      "PHP.4.11-13":
        "contentment can be learned, and Christ gives you strength for every situation.",
      "HEB.13.5":
        "you can be content with what you have, because God has promised never to leave you.",
    },
    today:
      "thank God for three gifts he has given you, pray for the person you envy, and examine your conscience about comparing yourself with others.",
  },
  sickness: {
    notes: {
      "JAS.5.14-15":
        "when you are sick you can call the priests of the Church to pray over you and anoint you, and the Lord will raise you up.",
      "2CO.12.9": "God's grace is enough for you, and his power is made perfect in weakness.",
      "ROM.8.18":
        "the sufferings of this time are nothing compared with the glory God has prepared for you.",
      "PSA.41.4": "the Lord sustains you on your sickbed.",
      "ISA.53.4-5": "Jesus has carried our sorrows, and by his wounds we are healed.",
      "COL.1.24":
        "your suffering, united with Christ's, can be offered for the good of the Church.",
      "1PE.4.13":
        "sharing in Christ's sufferings also means sharing in his joy when his glory is revealed.",
      "MAT.11.28":
        "Jesus invites you to come to him when you are weary and burdened, and he will give you rest.",
    },
    today:
      "ask for the Anointing of the Sick if you are seriously ill, offer your suffering with Jesus' Passion, and pray the Divine Mercy Chaplet.",
  },
  family: {
    notes: {
      "EPH.4.2-3":
        "keeping peace at home takes humility, gentleness and patience, bearing with one another in love.",
      "COL.3.12-15":
        "you can clothe yourself with compassion, kindness and patience, forgive as the Lord forgave you, and let Christ's peace rule your home.",
      "COL.3.20-21":
        "children are called to obey their parents, and parents are called not to provoke their children, so that no one loses heart.",
      "EPH.6.1-4":
        "honoring your father and mother is God's commandment, and parents should raise their children with patience in the Lord.",
      "PRO.15.1": "a gentle answer can calm a family quarrel that a harsh word would make worse.",
      "ROM.12.18": "as far as it depends on you, you should live at peace with everyone.",
      "MAT.5.9": "peacemakers are blessed, and are called children of God.",
    },
    today:
      "pray the Joyful Mysteries for your family, ask the Holy Family to bring peace, and make one small step toward reconciliation.",
  },
  marriage: {
    notes: {
      "1CO.13.4-7":
        "love is patient and kind, keeps no record of wrongs, and bears and hopes all things.",
      "EPH.4.2-3":
        "humility, gentleness and patience help you bear with one another in love and keep peace between you.",
      "EPH.5.25":
        "husbands are called to love their wives as Christ loved the Church and gave himself for her.",
      "ROM.12.10": "you can outdo one another in showing honor and tender affection.",
      "MRK.10.7-9":
        "in marriage the two become one, and what God has joined together no one should separate.",
      "ECC.4.9-12":
        "two are better than one, and a cord of three strands, with God, is not easily broken.",
      "1PE.3.8-9": "instead of repaying an insult with an insult, you can answer with a blessing.",
    },
    today:
      "pray together if you can, even briefly, examine your own part in the conflict first, and pray the Joyful Mysteries for your home.",
  },
  money: {
    notes: {
      "MAT.6.31-33":
        "your Father knows what you need, so you can seek his kingdom first and trust him with the rest.",
      "PHP.4.19": "God will supply what you truly need from his riches in Christ Jesus.",
      "HEB.13.5":
        "you can be free from the love of money and content with what you have, because God will never leave you.",
      "1TI.6.6-10":
        "godliness with contentment is great gain, and the love of money leads people into many sorrows.",
      "PSA.37.25":
        "the psalmist never saw the righteous forsaken, so you can trust that God provides.",
      "COL.3.23-24":
        "whatever work you do, you can do it with all your heart as for the Lord, and he sees it.",
      "PRO.16.3": "when you entrust your work and plans to the Lord, he will set them in order.",
      "PSA.55.23": "you can cast your burden on the Lord, and he will sustain you.",
    },
    today:
      "offer your work to God this morning, do the next honest task well, and pray the Memorare for your needs.",
  },
  doubt: {
    notes: {
      "MRK.9.23":
        "you can pray, as the father in the Gospel did: Lord, I believe; help my unbelief.",
      "JHN.20.27-29":
        "Jesus met Thomas in his doubt with patience, and those who believe without seeing are blessed.",
      "HEB.11.1": "faith is trusting in what is hoped for and not yet seen.",
      "HEB.11.6": "God rewards those who seek him, even when the seeking is hard.",
      "MAT.14.31":
        "when Peter began to sink, Jesus reached out his hand at once; he does the same for you.",
      "JAS.1.5-6": "you can ask God for wisdom, and he gives it generously and without reproach.",
      "LUK.17.5": "you can ask the Lord, as the apostles did, to increase your faith.",
      "ROM.10.17":
        "faith grows by hearing the word of Christ, so keep reading and listening to it.",
    },
    today:
      "pray the Act of Faith, read a Gospel slowly, and bring your questions to a priest or a trusted Catholic friend.",
  },
  scruples: {
    notes: {
      "1JN.3.20":
        "even when your heart condemns you, God is greater than your heart and knows everything.",
      "ROM.8.1": "there is no condemnation for those who are in Christ Jesus.",
      "ROM.8.38-39": "nothing can separate you from the love of God in Christ Jesus.",
      "PSA.103.8-14": "God is merciful and gracious, and he remembers that you are only dust.",
      "MAT.11.28-30": "Jesus' yoke is easy and his burden is light, and he offers you rest.",
      "1JN.4.18": "God's perfect love drives out fear of punishment.",
      "LUK.15.7":
        "heaven rejoices over a sinner who repents; God is looking for your return, not your failure.",
    },
    today:
      "follow your confessor's advice instead of your fears, pray the Divine Mercy Chaplet, and trust that a sin confessed is forgiven.",
  },
  speech: {
    notes: {
      "EPH.4.25": "you can put away lying and speak the truth, because we belong to one another.",
      "EPH.4.29": "your words can build others up and give grace to those who hear them.",
      "PRO.12.22": "lying lips displease the Lord, but those who act faithfully are his delight.",
      "JAS.3.5-10":
        "the tongue is small but powerful, and the same mouth should not both bless God and curse people.",
      "COL.3.9-10":
        "lying belongs to the old self, and you can put on the new self that is renewed in God's image.",
      "PRO.18.21": "death and life are in the power of the tongue, so your words matter.",
      "PSA.141.3": "you can ask the Lord to set a guard over your mouth.",
    },
    today:
      "examine your conscience about your words, go to Confession, and where you can, tell the truth or ask forgiveness from the person you hurt.",
  },
  sloth: {
    notes: {
      "PRO.6.6-11":
        "the ant works without anyone forcing it, and small, steady effort keeps want away.",
      "COL.3.23-24":
        "you can do your work with all your heart as for the Lord, not just for people.",
      "ROM.12.11": "you can serve the Lord with zeal and a fervent spirit.",
      "PRO.13.4": "wishing is not enough, but diligent effort is rewarded.",
      "ECC.9.10": "whatever your hand finds to do, you can do it with all your strength.",
      "2TH.3.10-12":
        "honest work is part of a Christian life, and quiet diligence is better than idleness.",
      "EPH.5.15-16": "you can live wisely and make the most of your time.",
    },
    today:
      "choose one task and do it well, offer it to God, and set a simple plan of life with a fixed time for prayer and work.",
  },
  gratitude: {
    notes: {
      "1TH.5.16-18":
        "rejoicing, praying and giving thanks in all circumstances is God's will for you.",
      "PSA.118.24": "this day is a gift the Lord has made, and you can rejoice in it.",
      "PHP.4.4": "you can rejoice in the Lord always.",
      "PSA.100.4": "you can enter God's presence with thanksgiving and praise.",
      "COL.3.15-17":
        "whatever you do, you can do it in the name of the Lord Jesus, giving thanks to the Father.",
      "PSA.136.1": "the Lord is good, and his mercy endures forever.",
      "LUK.1.46-49": "you can join Mary in praising God for the great things he has done for you.",
    },
    today:
      "thank God for the gifts of this day by name, pray the Glorious Mysteries, and share your joy with someone.",
  },
  discernment: {
    notes: {
      "PRO.3.5-6":
        "if you trust the Lord with all your heart rather than your own understanding, he will direct your path.",
      "JER.29.11": "God has plans for your welfare, to give you a future and a hope.",
      "JAS.1.5": "you can ask God for wisdom, and he gives it generously.",
      "PSA.32.8": "the Lord promises to instruct you and guide you in the way you should go.",
      "ROM.12.2":
        "a mind renewed by God can discern his will, what is good and pleasing and perfect.",
      "1SA.3.10": "you can pray, like Samuel: Speak, Lord, for your servant is listening.",
      "LUK.1.38":
        'Mary\'s yes, "let it be done to me according to your word," is a model for your own.',
      "ISA.30.21": "God will show you the way to walk in it.",
    },
    today:
      "pray the Come, Holy Spirit, spend some quiet time listening, and talk the decision over with a priest or a wise Catholic friend.",
  },
  persecution: {
    notes: {
      "MAT.5.10-12":
        "you are blessed when you are mocked for Christ's sake, and your reward in heaven is great.",
      "JHN.15.18-19":
        "if the world hates you, it hated Jesus first, and he has chosen you as his own.",
      "2TI.3.12":
        "all who want to live a godly life in Christ will meet opposition, so you are not alone in it.",
      "1PE.4.14": "if you are insulted for the name of Christ, the Spirit of God rests on you.",
      "ROM.1.16": "you need not be ashamed of the Gospel, because it is the power of God.",
      "MRK.8.38": "Jesus asks you not to be ashamed of him or his words.",
      "1PE.3.15-16": "you can be ready to explain your hope, always with gentleness and respect.",
    },
    today:
      "pray for those who mock you, ask St. Michael for courage, and stay gentle and respectful when you speak about your faith.",
  },
  sadness: {
    notes: {
      "PSA.42.6": "you can tell your sad soul to hope in God, because you will praise him again.",
      "PSA.34.19": "the Lord is near to the brokenhearted.",
      "ISA.61.1-3":
        "Christ came to heal the brokenhearted and to give the oil of gladness in place of mourning.",
      "JHN.16.20-22":
        "your sorrow will be turned into joy, and no one will take that joy from you.",
      "MAT.5.5": "those who mourn are blessed, for they will be comforted.",
      "2CO.1.3-4": "God is the God of all comfort, and he comforts you in every trouble.",
      "PSA.30.6": "weeping may last through the night, but joy comes with the morning.",
      "PSA.147.3": "God heals the brokenhearted and binds up their wounds.",
    },
    today:
      "tell God honestly how you feel, pray the Memorare, and if the sadness is heavy or lasting, speak with someone you trust or a doctor.",
  },
  return: {
    notes: {
      "LUK.15.18-24":
        "the Father is already watching for you, and he runs to embrace you as soon as you turn toward home.",
      "JOL.2.12-13":
        "God asks you to return to him with your whole heart, because he is gracious and merciful.",
      "EZK.36.26": "God promises to give you a new heart and a new spirit.",
      "ISA.55.6-7":
        "you can seek the Lord while he may be found, because he will abundantly pardon.",
      "REV.3.20": "Jesus stands at the door of your heart and knocks; you only need to open it.",
      "ZEC.1.3": "if you return to the Lord, he will return to you.",
      "ACT.3.19": "if you repent and turn back, your sins will be wiped away.",
    },
    today:
      "go to Confession, even if it has been many years, tell the priest it has been a long time, and let him help you.",
  },
  trust: {
    notes: {
      "PRO.3.5-6":
        "you can trust the Lord with all your heart, and he will make your path straight.",
      "LUK.22.42": "Jesus himself prayed, not my will but yours be done, even in agony.",
      "ROM.8.28": "God works all things together for good for those who love him.",
      "PSA.37.5": "if you commit your way to the Lord and trust in him, he will act.",
      "ISA.55.8-9": "God's ways are higher than your ways, even when you cannot understand them.",
      "MAT.6.10": "you can pray every day for God's will to be done.",
      "JER.29.11": "God's plans for you are for peace and for a future full of hope.",
    },
    today:
      'pray the Divine Mercy Chaplet and say, "Jesus, I trust in you," offering him the thing you cannot control.',
  },
  patience: {
    notes: {
      "PSA.27.14": "you can wait for the Lord with courage, and he will strengthen your heart.",
      "ISA.40.31": "those who wait for the Lord renew their strength.",
      "ROM.12.12": "you can rejoice in hope, be patient in trouble and keep praying.",
      "JAS.5.7-8":
        "like a farmer waiting for the rain, you can wait patiently and strengthen your heart.",
      "LAM.3.25-26": "the Lord is good to those who wait for him in silence.",
      "GAL.6.9":
        "you should not grow tired of doing good, because the harvest will come in due time.",
      "ECC.3.1": "there is a right time for everything under heaven.",
    },
    today:
      "offer God your waiting, pray the Joyful Mysteries with Mary, who waited in faith, and do today's good without worrying about the harvest.",
  },
  confession: {
    notes: {
      "PSA.51.3-6":
        "you can ask God for mercy with the words of David, who confessed his sin and was forgiven.",
      "1JN.1.8-9": "if you confess your sins, God is faithful and just to forgive you.",
      "JHN.20.21-23":
        "Jesus gave his apostles the power to forgive sins, and he still forgives you through the priest in Confession.",
      "JAS.5.16": "confessing your sins brings healing.",
      "PRO.28.13": "whoever confesses and forsakes his sins will find mercy.",
      "LUK.15.7": "there is joy in heaven over every sinner who repents.",
      "ACT.3.19": "if you repent and turn back, your sins will be wiped away.",
    },
    today:
      "examine your conscience, pray an Act of Contrition, and go to Confession, trusting that God is waiting to forgive you.",
  },
};
