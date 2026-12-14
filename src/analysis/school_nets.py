SCHOOL_NETS = {
    "14": {
        "name_zh": "港島東",
        "district": "東區",
        "description": "傳統名校區，多名津貼學校，Band 1 比例高",
        "top_schools": [
            {"name": "寶血小學", "type": "津貼"},
            {"name": "聖馬可小學", "type": "津貼"},
            {"name": "粵華小學", "type": "津貼"},
            {"name": "北角協恩中學附屬小學", "type": "津貼"},
            {"name": "聖貞德小學", "type": "津貼"},
        ],
    },
    "31": {
        "name_zh": "油尖旺",
        "district": "油尖旺區",
        "description": "九龍核心市區，傳統名校集中",
        "top_schools": [
            {"name": "拔萃小學", "type": "津貼"},
            {"name": "嘉諾撒聖瑪利學校", "type": "津貼"},
            {"name": "聖方濟各天主教小學", "type": "津貼"},
            {"name": "保良局壹佰伍拾年紀念小學", "type": "津貼"},
        ],
    },
    "32": {
        "name_zh": "油尖旺",
        "district": "油尖旺區",
        "description": "大角咀一帶，學校質素穩定",
        "top_schools": [
            {"name": "保良局陳守仁小學", "type": "津貼"},
            {"name": "大角咀天主教小學", "type": "津貼"},
            {"name": "中華基督教會基全小學", "type": "津貼"},
            {"name": "保良局奧林匹斯小學", "type": "津貼"},
        ],
    },
    "34": {
        "name_zh": "九龍城",
        "district": "九龍城區",
        "description": "啟德發展區所在校網，傳統名校林立",
        "top_schools": [
            {"name": "陳瑞祺（喇沙）小學", "type": "津貼"},
            {"name": "聖公會聖十架小學", "type": "津貼"},
            {"name": "保良局何壽南小學", "type": "津貼"},
            {"name": "天主教伍華小學", "type": "津貼"},
            {"name": "樂善堂王仲銘中學", "type": "津貼"},
        ],
    },
    "40": {
        "name_zh": "九龍城",
        "district": "九龍城/深水埗",
        "description": "九龍區核心校網，學校質素穩定",
        "top_schools": [
            {"name": "長沙灣天主教小學", "type": "津貼"},
            {"name": "聖方濟各天主教小學", "type": "津貼"},
            {"name": "陳瑞祺（喇沙）小學", "type": "津貼"},
            {"name": "聖公會基福小學", "type": "津貼"},
            {"name": "保良局田家炳小學", "type": "津貼"},
        ],
    },
    "41": {
        "name_zh": "九龍城",
        "district": "九龍城/九龍塘",
        "description": "「九龍區校網王」，傳統豪宅區，名校集中地",
        "top_schools": [
            {"name": "喇沙小學", "type": "津貼"},
            {"name": "拔萃小學", "type": "津貼"},
            {"name": "瑪利諾修院學校（小學部）", "type": "津貼"},
            {"name": "嘉諾撒聖家學校", "type": "津貼"},
            {"name": "聖公會聖玛太大諸侯學校", "type": "津貼"},
        ],
    },
    "72": {
        "name_zh": "天水圍",
        "district": "元朗區",
        "description": "新界西主要校網，學校數量多",
        "top_schools": [
            {"name": "天水圍官立小學", "type": "官立"},
            {"name": "寶覺小學", "type": "津貼"},
            {"name": "順德聯誼總會鄭府紀念小學", "type": "津貼"},
            {"name": "保良局陸慶濤小學", "type": "津貼"},
        ],
    },
    "91": {
        "name_zh": "沙田",
        "district": "沙田區",
        "description": "新界東核心校網，多間 Band 1 學校",
        "top_schools": [
            {"name": "沙田官立小學", "type": "官立"},
            {"name": "浸信會沙田圍呂明才小學", "type": "津貼"},
            {"name": "陳白沙紀念小學", "type": "津貼"},
            {"name": "聖羅撒學校", "type": "津貼"},
            {"name": "保良局胡忠小學", "type": "津貼"},
        ],
    },
}

def get_school_net_info(net: str) -> dict:
    return SCHOOL_NETS.get(net, {
        "name_zh": "未知",
        "district": "",
        "description": "資料待更新",
        "top_schools": [],
    })
