// 32-character roster. Pending entries use basic combat only; no invented skills.
(function(root){'use strict';
const roster=[
{
  "id": "katja",
  "name": "카티야",
  "cost": 2,
  "role": "원거리 평타",
  "affiliations": [
    "카페",
    "저격수"
  ],
  "baseStats": {
    "hp": 750,
    "atk": 66,
    "amp": 0,
    "range": 3,
    "def": 20,
    "as": 0.95
  },
  "implemented": true,
  "main": "atk",
  "asset": {
    "sd": "assets/characters/katja.webp"
  }
},
{
  "id": "haze",
  "name": "헤이즈",
  "cost": 3,
  "role": "원거리 스킬",
  "affiliations": [
    "카페",
    "무기상인"
  ],
  "baseStats": {
    "hp": 740,
    "atk": 49,
    "amp": 145,
    "range": 3,
    "def": 20,
    "as": 0.8
  },
  "implemented": true,
  "main": "amp",
  "asset": {
    "sd": "assets/characters/haze.webp"
  }
},
{
  "id": "aiden",
  "name": "에이든",
  "cost": 1,
  "role": "전사",
  "affiliations": [
    "카페",
    "에레보스"
  ],
  "baseStats": {
    "hp": 990,
    "atk": 64,
    "amp": 0,
    "range": 1,
    "def": 32,
    "as": 0.88
  },
  "implemented": true,
  "main": "atk",
  "asset": {
    "sd": "assets/characters/aiden.webp"
  }
},
{
  "id": "elena",
  "name": "엘레나",
  "cost": 1,
  "role": "탱커",
  "affiliations": [
    "페르소나"
  ],
  "baseStats": {
    "hp": 1050,
    "atk": 45,
    "amp": 65,
    "range": 1,
    "def": 40,
    "as": 0.72
  },
  "implemented": true,
  "main": "amp",
  "asset": {
    "sd": "assets/characters/elena.webp"
  }
},
{
  "id": "silvia",
  "name": "실비아",
  "cost": 2,
  "role": "원거리 스킬",
  "affiliations": [
    "페르소나",
    "여행자"
  ],
  "baseStats": {
    "hp": 750,
    "atk": 49,
    "amp": 116,
    "range": 3,
    "def": 20,
    "as": 0.85
  },
  "implemented": true,
  "main": "amp",
  "asset": {
    "sd": "assets/characters/silvia.webp"
  }
},
{
  "id": "alex",
  "name": "알렉스",
  "cost": 3,
  "role": "전사",
  "affiliations": [
    "페르소나",
    "에레보스"
  ],
  "baseStats": {
    "hp": 1020,
    "atk": 79,
    "amp": 0,
    "range": 1,
    "def": 38,
    "as": 0.88
  },
  "implemented": true,
  "main": "atk",
  "asset": {
    "sd": "assets/characters/alex.webp"
  }
},
  {
    "id": "hyunwoo",
    "name": "멧현우",
    "cost": 1,
    "role": "전사",
    "affiliations": [
      "현우정신",
      "파자마"
    ],
    "baseStats": {
      "hp": 1080,
      "atk": 76,
      "amp": 0,
      "range": 1,
      "def": 39,
      "as": 0.92
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/hyunwoo.webp"
    }
  },
  {
    "id": "adela",
    "name": "꿈델라",
    "cost": 2,
    "role": "원거리 스킬",
    "affiliations": [
      "파자마"
    ],
    "baseStats": {
      "hp": 760,
      "atk": 50,
      "amp": 126,
      "range": 3,
      "def": 21,
      "as": 0.8
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/adela.webp"
    }
  },
  {
    "id": "dailin",
    "name": "다이린",
    "cost": 3,
    "role": "전사",
    "affiliations": [
      "파자마"
    ],
    "baseStats": {
      "hp": 1030,
      "atk": 78,
      "amp": 0,
      "range": 1,
      "def": 36,
      "as": 0.922
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/dailin.webp"
    }
  },
  {
    "id": "yuki",
    "name": "유키멍",
    "cost": 2,
    "role": "전사",
    "affiliations": [
      "파자마",
    "검사"
  ],
    "baseStats": {
      "hp": 1110,
      "atk": 72,
      "amp": 0,
      "range": 1,
      "def": 42,
      "as": 0.84
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/yuki.webp"
    }
  },
  {
    "id": "rio",
    "name": "리오",
    "cost": 2,
    "role": "원거리 평타",
    "affiliations": [
      "바니걸"
    ],
    "baseStats": {
      "hp": 735,
      "atk": 76,
      "amp": 0,
      "range": 3,
      "def": 18,
      "as": 1.08
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/rio.webp"
    }
  },
  {
    "id": "justina",
    "name": "유스티나",
    "cost": 1,
    "role": "원거리 스킬",
    "affiliations": [
      "바니걸",
      "에레보스"
    ],
    "baseStats": {
      "hp": 770,
      "atk": 51,
      "amp": 112,
      "range": 3,
      "def": 21,
      "as": 0.84
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/justina.webp"
    }
  },
  {
    "id": "jenny",
    "name": "제니",
    "cost": 2,
    "role": "원거리 스킬",
    "affiliations": [
      "바니걸"
    ],
    "baseStats": {
      "hp": 745,
      "atk": 50,
      "amp": 118,
      "range": 3,
      "def": 19,
      "as": 0.86
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/jenny.webp"
    }
  },
  {
    "id": "nicky",
    "name": "니키",
    "cost": 3,
    "role": "전사",
    "affiliations": [
      "바니걸"
    ],
    "baseStats": {
      "hp": 1010,
      "atk": 62,
      "amp": 104,
      "range": 1,
      "def": 38,
      "as": 0.86
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/nicky.webp"
    }
  },
  {
    "id": "shurin",
    "name": "슈린",
    "cost": 3,
    "role": "전사",
    "affiliations": [
      "수영복",
    "검사"
  ],
    "baseStats": {
      "hp": 965,
      "atk": 80,
      "amp": 0,
      "range": 1,
      "def": 31,
      "as": 0.928
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/shurin.webp"
    }
  },
  {
    "id": "marcus",
    "name": "마커스",
    "cost": 2,
    "role": "탱커",
    "affiliations": [
      "수영복",
    "피의 나선"
  ],
    "baseStats": {
      "hp": 1260,
      "atk": 60,
      "amp": 0,
      "range": 1,
      "def": 53,
      "as": 0.75
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/marcus.webp"
    }
  },
  {
    "id": "ian",
    "name": "이안",
    "cost": 3,
    "role": "전사",
    "affiliations": [
      "마츠리"
    ],
    "baseStats": {
      "hp": 925,
      "atk": 79,
      "amp": 0,
      "range": 1,
      "def": 30,
      "as": 0.92
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/ian.webp"
    }
  },
  {
    "id": "yumin",
    "name": "유민",
    "cost": 2,
    "role": "원거리 스킬",
    "affiliations": [
      "수영복"
    ],
    "baseStats": {
      "hp": 755,
      "atk": 48,
      "amp": 122,
      "range": 3,
      "def": 20,
      "as": 0.8
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/yumin.webp"
    }
  },
  {
    "id": "debi-marlene",
    "name": "데비&마를렌",
    "cost": 1,
    "role": "전사",
    "affiliations": [
      "수영복",
    "검사"
  ],
    "baseStats": {
      "hp": 1060,
      "atk": 70,
      "amp": 0,
      "range": 1,
      "def": 38,
      "as": 0.88
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/debi-marlene.webp"
    }
  },
  {
    "id": "garnet",
    "name": "가넷",
    "cost": 2,
    "role": "탱커",
    "affiliations": [
      "마츠리",
      "애증"
    ],
    "baseStats": {
      "hp": 1210,
      "atk": 50,
      "amp": 72,
      "range": 1,
      "def": 48,
      "as": 0.76
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/garnet.webp"
    }
  },
  {
    "id": "kenneth",
    "name": "케네스",
    "cost": 1,
    "role": "전사",
    "affiliations": [
      "마츠리",
    "피의 나선"
  ],
    "baseStats": {
      "hp": 1015,
      "atk": 73,
      "amp": 0,
      "range": 1,
      "def": 34,
      "as": 0.88
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/kenneth.webp"
    }
  },
  {
    "id": "irem",
    "name": "이렘",
    "cost": 3,
    "role": "근거리 스킬",
    "affiliations": [
      "마츠리",
    "고양이"
  ],
    "baseStats": {
      "hp": 850,
      "atk": 56,
      "amp": 128,
      "range": 1,
      "def": 27,
      "as": 0.921
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/irem.webp"
    }
  },
  {
    "id": "laura",
    "name": "라우라",
    "cost": 3,
    "role": "근거리 스킬",
    "affiliations": [
      "프리즌"
    ],
    "baseStats": {
      "hp": 865,
      "atk": 55,
      "amp": 124,
      "range": 1,
      "def": 28,
      "as": 0.88
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/laura.webp"
    }
  },
  {
    "id": "bianca",
    "name": "비앙카",
    "cost": 2,
    "role": "원거리 스킬",
    "affiliations": [
      "프리즌"
    ],
    "baseStats": {
      "hp": 735,
      "atk": 46,
      "amp": 132,
      "range": 3,
      "def": 18,
      "as": 0.76
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/bianca.webp"
    }
  },
  {
    "id": "cathy",
    "name": "캐시",
    "cost": 3,
    "role": "암살자",
    "affiliations": [
      "프리즌"
    ],
    "baseStats": {
      "hp": 805,
      "atk": 54,
      "amp": 136,
      "range": 1,
      "def": 23,
      "as": 0.72
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/cathy.webp"
    }
  },
  {
    "id": "abigail",
    "name": "아비게일",
    "cost": 1,
    "role": "전사",
    "affiliations": [
      "프리즌",
    "피의 나선"
  ],
    "baseStats": {
      "hp": 990,
      "atk": 60,
      "amp": 92,
      "range": 1,
      "def": 34,
      "as": 0.87
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/abigail.webp"
    }
  },
  {
    "id": "leny",
    "name": "레니",
    "cost": 1,
    "role": "서포터",
    "affiliations": [
      "군악대",
    "헌신"
  ],
    "baseStats": {
      "hp": 845,
      "atk": 46,
      "amp": 88,
      "range": 2,
      "def": 27,
      "as": 0.78
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/leny.webp"
    }
  },
  {
    "id": "hart",
    "name": "하트",
    "cost": 1,
    "role": "원거리 평타",
    "affiliations": [
      "군악대",
      "헌신"
    ],
    "baseStats": {
      "hp": 720,
      "atk": 64,
      "amp": 0,
      "range": 3,
      "def": 17,
      "as": 1.04
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/hart.webp"
    }
  },
  {
    "id": "isol",
    "name": "아이솔",
    "cost": 1,
    "role": "원거리 평타",
    "affiliations": [
      "새해",
    "리로드"
  ],
    "baseStats": {
      "hp": 750,
      "atk": 72,
      "amp": 0,
      "range": 3,
      "def": 18,
      "as": 1.02
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/isol.webp"
    }
  },
  {
    "id": "chloe",
    "name": "클로에",
    "cost": 2,
    "role": "원거리 평타",
    "affiliations": [
      "새해"
    ],
    "baseStats": {
      "hp": 690,
      "atk": 65,
      "amp": 0,
      "range": 3,
      "def": 16,
      "as": 0.924
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/chloe.webp"
    }
  },
  {
    "id": "sua",
    "name": "수아",
    "cost": 2,
    "role": "전사",
    "affiliations": [
      "새해"
    ],
    "baseStats": {
      "hp": 1080,
      "atk": 58,
      "amp": 102,
      "range": 1,
      "def": 39,
      "as": 0.82
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/sua.webp"
    }
  },
  {
    "id": "johann",
    "name": "요한",
    "cost": 1,
    "role": "서포터",
    "affiliations": [
      "악마사냥꾼",
    "헌신"
  ],
    "baseStats": {
      "hp": 830,
      "atk": 44,
      "amp": 90,
      "range": 2,
      "def": 28,
      "as": 0.76
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/johann.webp"
    }
  },
  {
    "id": "nadine",
    "name": "나딘",
    "cost": 3,
    "role": "원거리 평타",
    "affiliations": [
      "악마사냥꾼",
    "사냥꾼"
  ],
    "baseStats": {
      "hp": 730,
      "atk": 74,
      "amp": 0,
      "range": 3,
      "def": 17,
      "as": 0.924
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/nadine.webp"
    }
  },
  {
    "id": "bernice",
    "name": "버니스",
    "cost": 2,
    "role": "원거리 평타",
    "affiliations": [
      "악마사냥꾼",
    "사냥꾼"
  ],
    "baseStats": {
      "hp": 780,
      "atk": 58,
      "amp": 0,
      "range": 2,
      "def": 22,
      "as": 0.83
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/bernice.webp"
    }
  },
  {
    "id": "rozzi",
    "name": "로지",
    "cost": 1,
    "role": "원거리 평타",
    "affiliations": [
      "메이드",
    "리로드"
  ],
    "baseStats": {
      "hp": 705,
      "atk": 65,
      "amp": 0,
      "range": 3,
      "def": 16,
      "as": 0.84
    },
    "implemented": true,
    "main": "atk",
    "asset": {
      "sd": "assets/characters/rozzi.webp"
    }
  },
  {
    "id": "aya",
    "name": "아야",
    "cost": 3,
    "role": "원거리 스킬",
    "affiliations": [
      "메이드",
    "저격수"
  ],
    "baseStats": {
      "hp": 720,
      "atk": 48,
      "amp": 128,
      "range": 3,
      "def": 18,
      "as": 0.82
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/aya.webp"
    }
  },
  {
    "id": "mirka",
    "name": "미르카",
    "cost": 3,
    "role": "탱커",
    "affiliations": [
      "메이드"
    ],
    "baseStats": {
      "hp": 1370,
      "atk": 52,
      "amp": 36,
      "range": 1,
      "def": 58,
      "as": 0.72
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/mirka.webp"
    }
  },
  {
    "id": "charlotte",
    "name": "샬럿",
    "cost": 1,
    "role": "서포터",
    "affiliations": [
      "치유의 노래",
    "헌신"
  ],
    "baseStats": {
      "hp": 860,
      "atk": 43,
      "amp": 94,
      "range": 2,
      "def": 29,
      "as": 0.75
    },
    "implemented": true,
    "main": "amp",
    "asset": {
      "sd": "assets/characters/charlotte.webp"
    }
  },
  {
    "id":"wild_boar","name":"멧돼지","cost":0,"role":"야생동물","affiliations":[],
    "baseStats":{"hp":360,"atk":25,"amp":0,"range":1,"def":18,"as":0.62},
    "implemented":true,"main":"atk","pveOnly":true,"asset":{"sd":"assets/characters/wild_boar.webp"}
  },
  {
    "id":"wild_dog","name":"들개","cost":0,"role":"야생동물","affiliations":[],
    "baseStats":{"hp":300,"atk":29,"amp":0,"range":1,"def":14,"as":0.78},
    "implemented":true,"main":"atk","pveOnly":true,"asset":{"sd":"assets/characters/wild_dog.webp"}
  },
  {
    "id":"wild_wolf","name":"늑대","cost":0,"role":"야생동물","affiliations":[],
    "baseStats":{"hp":430,"atk":34,"amp":0,"range":1,"def":20,"as":0.82},
    "implemented":true,"main":"atk","pveOnly":true,"asset":{"sd":"assets/characters/wild_wolf.webp"}
  },
  {
    "id":"wild_bear","name":"곰","cost":0,"role":"야생동물","affiliations":[],
    "baseStats":{"hp":650,"atk":42,"amp":0,"range":1,"def":30,"as":0.58},
    "implemented":true,"main":"atk","pveOnly":true,"asset":{"sd":"assets/characters/wild_bear.webp"}
  }

,{"id":"boss_alpha","name":"알파","cost":0,"role":"보스","affiliations":[],"baseStats":{"hp":6700,"atk":105,"amp":0,"range":1,"def":34,"as":0.65},"implemented":true,"main":"atk","pveOnly":true,"asset":{"sd":"assets/characters/boss_alpha.webp"}},
{"id":"boss_omega","name":"오메가","cost":0,"role":"보스","affiliations":[],"baseStats":{"hp":10000,"atk":142,"amp":0,"range":1,"def":49,"as":0.65},"implemented":true,"main":"atk","pveOnly":true,"asset":{"sd":"assets/characters/boss_omega.webp"}},
{"id":"boss_wickeline","name":"위클라인","cost":0,"role":"보스","affiliations":[],"baseStats":{"hp":14200,"atk":166,"amp":0,"range":1,"def":60,"as":0.70},"implemented":true,"main":"atk","pveOnly":true,"asset":{"sd":"assets/characters/boss_wickeline.webp"}}

];
roster.push(...[
 {
  "id": "shoichi",
  "name": "쇼이치",
  "cost": 2,
  "role": "암살자",
  "baseStats": {
   "hp": 910,
   "atk": 48,
   "amp": 112,
   "range": 1,
   "def": 31,
   "as": 0.92
  },
  "main": "amp",
  "skin": "히트맨 쇼이치",
  "affiliations": [
   "청부업자",
   "단검"
  ],
  "asset": {
   "sd": "assets/characters/shoichi.webp"
  },
  "implemented": true
 },
 {
  "id": "daniel",
  "name": "다니엘",
  "cost": 1,
  "role": "암살자",
  "baseStats": {
   "hp": 825,
   "atk": 53,
   "amp": 0,
   "range": 1,
   "def": 28,
   "as": 0.9
  },
  "main": "atk",
  "skin": "화이트데이 다니엘",
  "affiliations": [
   "발렌타인",
   "단검"
  ],
  "asset": {
   "sd": "assets/characters/daniel.webp"
  },
  "implemented": true
 },
 {
  "id": "tazia",
  "name": "타지아",
  "cost": 2,
  "role": "근거리 스킬",
  "baseStats": {
   "hp": 1000,
   "atk": 46,
   "amp": 108,
   "range": 1,
   "def": 35,
   "as": 0.86
  },
  "main": "amp",
  "skin": "발렌타인 타지아",
  "affiliations": [
   "발렌타인"
  ],
  "asset": {
   "sd": "assets/characters/tazia.webp"
  },
  "implemented": true
 },
 {
  "id": "eva",
  "name": "이바",
  "cost": 3,
  "role": "원거리 스킬",
  "baseStats": {
   "hp": 950,
   "atk": 48,
   "amp": 125,
   "range": 3,
   "def": 30,
   "as": 0.82
  },
  "main": "amp",
  "skin": "발렌타인 이바",
  "affiliations": [
   "발렌타인",
   "VF폭주"
  ],
  "asset": {
   "sd": "assets/characters/eva.webp"
  },
  "implemented": true
 },
 {
  "id": "emma",
  "name": "엠마",
  "cost": 3,
  "role": "암살자",
  "baseStats": {
   "hp": 955,
   "atk": 48,
   "amp": 125,
   "range": 1,
   "def": 32,
   "as": 0.9
  },
  "main": "amp",
  "skin": "사관후보생 엠마",
  "affiliations": [
   "사관후보생",
   "마술사"
  ],
  "asset": {
   "sd": "assets/characters/emma.webp"
  },
  "implemented": true
 },
 {
  "id": "eleven",
  "name": "일레븐",
  "cost": 1,
  "role": "탱커",
  "baseStats": {
   "hp": 1180,
   "atk": 43,
   "amp": 80,
   "range": 1,
   "def": 43,
   "as": 0.68
  },
  "main": "amp",
  "skin": "사관후보생 일레븐",
  "affiliations": [
   "사관후보생"
  ],
  "asset": {
   "sd": "assets/characters/eleven.webp"
  },
  "implemented": true
 },
 {
  "id": "luke",
  "name": "루크",
  "cost": 2,
  "role": "전사",
  "baseStats": {
   "hp": 1050,
   "atk": 60,
   "amp": 0,
   "range": 1,
   "def": 36,
   "as": 0.82
  },
  "main": "atk",
  "skin": "사관후보생 루크",
  "affiliations": [
   "사관후보생",
   "청부업자"
  ],
  "asset": {
   "sd": "assets/characters/luke.webp"
  },
  "implemented": true
 },
 {
  "id": "jan",
  "name": "얀",
  "cost": 1,
  "role": "근거리 스킬",
  "baseStats": {
   "hp": 935,
   "atk": 46,
   "amp": 90,
   "range": 1,
   "def": 32,
   "as": 0.83
  },
  "main": "amp",
  "skin": "사관후보생 얀",
  "affiliations": [
   "사관후보생",
   "운동선수"
  ],
  "asset": {
   "sd": "assets/characters/jan.webp"
  },
  "implemented": true
 },
 {
  "id": "echion",
  "name": "에키온",
  "cost": 2,
  "role": "암살자",
  "baseStats": {
   "hp": 965,
   "atk": 59,
   "amp": 0,
   "range": 1,
   "def": 32,
   "as": 0.82
  },
  "main": "atk",
  "skin": "뒷골목 에키온",
  "affiliations": [
   "뒷골목",
   "VF폭주"
  ],
  "asset": {
   "sd": "assets/characters/echion.webp"
  },
  "implemented": true
 },
 {
  "id": "karla",
  "name": "칼라",
  "cost": 2,
  "role": "원거리 스킬",
  "baseStats": {
   "hp": 865,
   "atk": 46,
   "amp": 108,
   "range": 3,
   "def": 27,
   "as": 0.85
  },
  "main": "amp",
  "skin": "뒷골목 칼라",
  "affiliations": [
   "뒷골목"
  ],
  "asset": {
   "sd": "assets/characters/karla.webp"
  },
  "implemented": true
 },
 {
  "id": "piolo",
  "name": "피올로",
  "cost": 1,
  "role": "근거리 스킬",
  "baseStats": {
   "hp": 960,
   "atk": 48,
   "amp": 88,
   "range": 1,
   "def": 33,
   "as": 0.8
  },
  "main": "amp",
  "skin": "스트리트 파이터 피올로",
  "affiliations": [
   "뒷골목"
  ],
  "asset": {
   "sd": "assets/characters/piolo.webp"
  },
  "implemented": true
 },
 {
  "id": "william",
  "name": "윌리엄",
  "cost": 3,
  "role": "원거리 평타",
  "baseStats": {
   "hp": 935,
   "atk": 68,
   "amp": 0,
   "range": 3,
   "def": 29,
   "as": 0.85
  },
  "main": "atk",
  "skin": "뒷골목 윌리엄",
  "affiliations": [
   "뒷골목",
   "운동선수"
  ],
  "asset": {
   "sd": "assets/characters/william.webp"
  },
  "implemented": true
 },
 {
  "id": "leon",
  "name": "레온",
  "cost": 1,
  "role": "근거리 스킬",
  "baseStats": {
   "hp": 980,
   "atk": 46,
   "amp": 84,
   "range": 1,
   "def": 34,
   "as": 0.8
  },
  "main": "amp",
  "skin": "썸머 파티 레온",
  "affiliations": [
   "수영복",
   "운동선수"
  ],
  "asset": {
   "sd": "assets/characters/leon.webp"
  },
  "implemented": true
 },
 {
  "id": "fiora",
  "name": "피오라",
  "cost": 2,
  "role": "근거리 스킬",
  "baseStats": {
   "hp": 990,
   "atk": 47,
   "amp": 105,
   "range": 1,
   "def": 34,
   "as": 0.87
  },
  "main": "amp",
  "skin": "하우스키퍼 피오라",
  "affiliations": [
   "운동선수",
   "메이드"
  ],
  "asset": {
   "sd": "assets/characters/fiora.webp"
  },
  "implemented": true
 },
 {
  "id": "priya",
  "name": "프리야",
  "cost": 2,
  "role": "서포터",
  "baseStats": {
   "hp": 900,
   "atk": 45,
   "amp": 105,
   "range": 3,
   "def": 30,
   "as": 0.8
  },
  "main": "amp",
  "skin": "테니스부 프리야",
  "affiliations": [
   "운동선수",
   "헌신"
  ],
  "asset": {
   "sd": "assets/characters/priya.webp"
  },
  "implemented": true
 }
]);
Object.assign(roster.find(r=>r.id==="johann"),{
 "id": "johann",
 "name": "요한",
 "cost": 2,
 "role": "서포터",
 "baseStats": {
  "hp": 950,
  "atk": 50,
  "amp": 120,
  "range": 3,
  "def": 33,
  "as": 0.8
 },
 "main": "amp"
});
Object.assign(roster.find(r=>r.id==="charlotte"),{
 "id": "charlotte",
 "name": "샬럿",
 "cost": 3,
 "role": "서포터",
 "baseStats": {
  "hp": 1050,
  "atk": 55,
  "amp": 150,
  "range": 3,
  "def": 38,
  "as": 0.85
 },
 "main": "amp"
});
roster.find(r=>r.id==='cathy').affiliations.push('단검');
roster.find(r=>r.id==='mirka').affiliations.push('뒷골목');
function freeze(v){if(v&&typeof v==='object'){Object.freeze(v);for(const x of Object.values(v))freeze(x)}return v}
for(const r of roster){if(!['atk','amp'].includes(r.main)||r.main==='atk'&&r.baseStats.amp!==0)throw new Error('Invalid adaptive base: '+r.id);freeze(r)}freeze(roster);const byId=Object.freeze(Object.fromEntries(roster.map(r=>[r.id,r])));const api={roster,byId};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ERRoster=api;})(globalThis);
