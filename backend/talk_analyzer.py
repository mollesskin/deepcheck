"""Finds pressure and fraud signs in a conversation or a message.

Plain rules, not a neural network: every hit can be shown to the user as the exact
words that caused it, and the rules are easy to extend. Languages: Russian, Kazakh,
English. A clean result means "no known signs found", never "this is safe".
"""

import re

MAX_CHARS = 12000

# Things a "don't tell anyone the code" warning is about. Such warnings come from real
# banks, so they must not count as a sign of fraud.
_SECRET_RU = r"(?:код\w*|парол\w*|пин[- ]?код\w*|cvv|cvc|смс|sms)"
_SECRET_EN = r"(?:code|password|passcode|pin|cvv|cvc|otp)"

# category -> (weight, critical, patterns)
RULES = {
    "code": (3, True, [
        rf"(?:назов\w+|назвать|продиктуй(?:те)?|продиктовать|скажи(?:те)?|сообщ(?:и|ите|ить)|пришли(?:те)?|прислать|отправ(?:ь|ьте|ить|ите)|перешли(?:те)?|введи(?:те)?|нужен|нужны)\s+(?:[\w-]+\s+){{0,4}}?{_SECRET_RU}",
        r"(?:код\w*|пароль)\s+(?:из|от)\s+(?:смс|sms|егов|egov|банка|сообщени\w+)\s+(?:\w+\s+){0,2}?(?:назов|продикт|скаж|сообщ|пришл)\w+",
        r"(?:введ(?:и|ите|ить)|укаж(?:и|ите)|сообщ(?:и|ите)|продиктуй(?:те)?)\s+(?:\w+\s+){0,2}?(?:данные|реквизиты|номер)\s+(?:\w+\s+)?карты",
        r"карта\w*\s+(?:деректер\w+|мәлімет\w+|нөмір\w+)\s+(?:\w+\s+){0,1}?(?:енгіз\w+|жаз\w+|айт\w+|жібер\w+)",
        r"(?:enter|send|give|confirm)\s+(?:\w+\s+){0,2}?card\s+(?:details|number|data)",
        r"(?:трех|трёх|три|3)\s*(?:значн\w+|цифр\w*)[^.!?\n]{0,30}(?:карт\w+|оборот\w*)",
        r"(?:код\w*|құпиясөз\w*|пароль\w*|sms\w*|смс\w*)\s*(?:\w+\s+){0,3}?(?:айт\w+|жібер\w+|жазып\s+жібер\w+|хабарла\w+)",
        rf"(?:tell|give|send|read|share|text)\s+(?:me|us)\s+(?:[\w-]+\s+){{0,5}}?{_SECRET_EN}",
        rf"(?:read|tell)\s+(?:out\s+)?(?:the|your)\s+(?:[\w-]+\s+){{0,3}}?{_SECRET_EN}",
    ]),
    "money": (3, True, [
        r"(?:перевед\w+|перевести|перечисл(?:и|ите|ить)|скинь(?:те)?|скинуть|закинь(?:те)?|закинуть|отправ(?:ь|ьте|ить|ите)|внес(?:и|ите|ти)|пополн(?:и|ите|ить)|оплат(?:и|ите|ить))\s+(?:[\w.,-]+\s+){0,5}?(?:деньг\w*|денег|сумм\w+|тенге|тг|тыс\w*|руб\w*|доллар\w*|счёт|счет|карт\w+|каспи|kaspi|комисси\w+|залог|предоплат\w+|пошлин\w+)",
        r"(?:безопасн\w+|резервн\w+|защищ[её]нн\w+|страхов\w+)\s+(?:сч[её]т\w*|ячейк\w+)",
        r"(?:сними\w*|снять|снимите)\s+(?:\w+\s+){0,3}?(?:наличн\w+|деньг\w+|все\s+деньг\w+)",
        r"(?:оформ(?:и|ите|ить)|возьми(?:те)?|взять)\s+(?:\w+\s+){0,3}?(?:кредит\w*|займ\w*)",
        r"(?:одолж\w+|займи\w*|займите)\s+(?:\w+\s+){0,4}?(?:денег|деньги|тенге|тг|тысяч\w*|до\s+завтра)",
        r"(?:ақша|теңге|қаражат)\w*\s+(?:\w+\s+){0,4}?(?:аудар\w+|жібер\w+|сал\w+|төле\w+)",
        r"(?:қауіпсіз|резервтік)\s+(?:шот\w*|есепшот\w*)",
        r"(?:несие|кредит)\w*\s+(?:\w+\s+){0,2}?(?:рәсімдеңіз\w*|рәсімдеу\s+керек|алыңыз|ал)\b",
        r"(?:wire|transfer|send|pay|deposit)\s+(?:[\w$.,-]+\s+){0,5}?(?:money|funds|\$?\d[\d.,]*|dollars|tenge|bitcoin|crypto|gift\s+cards?)",
        r"safe\s+account",
        r"(?:оплат(?:и|ите)|заплат(?:и|ите))\s+(?:\w+\s+){0,3}?(?:поставщик\w+|подрядчик\w+|партн[её]р\w+|сегодня|срочно|сейчас)",
        r"pay\s+(?:\w+\s+){0,3}?(?:supplier|vendor|contractor|invoice|partner)",
        r"(?:жеткізуші|серіктес|мердігер)\w*\s+(?:\w+\s+){0,2}?(?:төле|аудар)\w*",
    ]),
    "remote": (3, True, [
        r"\b(?:any\s?desk|rust\s?desk|team\s?viewer|air\s?droid|энидеск|эни\s?деск|раст\s?деск|тимвьювер)\w*",
        r"(?:включ\w+|запуст\w+|сдела\w+)\s+(?:\w+\s+){0,2}?(?:демонстраци\w+|трансляци\w+)\s+экрана",
        r"(?:скача\w+|установ\w+)\s+(?:\w+\s+){0,3}?(?:приложени\w+|программ\w+|apk)",
        r"(?:қосымша|бағдарлама)\w*\s+(?:\w+\s+){0,2}?(?:жүкте\w+|орнат\w+)",
        r"экран\w*\s+(?:\w+\s+){0,2}?(?:көрсет\w+|бөліс\w+)",
        r"(?:install|download)\s+(?:\w+\s+){0,3}?(?:app|software|program)|share\s+your\s+screen",
    ]),
    "secrecy": (2, False, [
        rf"(?:никому|никто)\s+(?:(?:ничего|об?\s+(?:этом|звонке|разговоре))\s+)*(?:не\s+)(?:говор\w+|рассказыв\w+|сообща\w+|должен\s+\w+)",
        r"не\s+(?:клад\w+|вешай\w*|бросай\w*|отключай\w*)\s*(?:трубк\w+|звонок|разговор\w*)?",
        r"(?:между\s+нами|это\s+(?:секрет|конфиденциально)|тайна\s+следствия|не\s+перезванива\w+)",
        r"(?:ешкімге|ешкім)\s+(?:\w+\s+){0,2}?(?:айтпа\w*|білмеу\w*|хабарлама\w*)",
        r"(?:тұтқаны|телефонды)\s+(?:қойма\w*|өшірме\w*)",
        rf"(?:don'?t|do\s+not)\s+(?:tell|call|talk\s+to)\s+(?:anyone|anybody|your|the\s+(?:bank|police))|keep\s+(?:this|it)\s+(?:a\s+)?(?:secret|between\s+us|confidential|quiet)|don'?t\s+hang\s+up|stay\s+on\s+the\s+line",
    ]),
    "authority": (2, False, [
        r"(?:служб\w+|отдел\w*|департамент\w*)\s+(?:\w+\s+){0,2}?безопасност\w+",
        r"(?:национальн\w+\s+банк\w*|нацбанк\w*|финмониторинг\w*|комитет\w*\s+национальной\s+безопасности|\bкнб\b)",
        r"(?:я|вас\s+беспокоит|говорит|это|звоню\s+из|из)\s+(?:\w+\s+){0,3}?(?:следовател\w+|полици\w+|прокуратур\w+|майор\w*|капитан\w*|сотрудник\w*\s+банк\w+|оператор\w*\s+\w+|техподдержк\w+)",
        r"(?:банк\w*|полиция\w*|прокуратура\w*|тергеуші\w*)\s*(?:\w+\s+){0,2}?(?:қауіпсіздік\s+қызмет\w+|қызметкері(?:мін)?\b|хабарласып\s+тұр\w+)",
        r"қауіпсіздік\s+қызмет\w+",
        r"(?:this\s+is|calling\s+from|i'?m\s+(?:from|with)|we\s+are)\s+(?:\w+\s+){0,4}?(?:bank|police|security|tax|fraud\s+department|tech(?:nical)?\s+support|it\s+department|it\b)",
    ]),
    "threat": (2, False, [
        r"(?:уголовн\w+\s+(?:дел\w+|ответственност\w+)|вас\s+(?:арестуют|посадят|задержат)|будет\s+арест)",
        r"(?:сч[её]т|карт\w+|аккаунт\w*|номер\w*|доступ)\s+(?:\w+\s+){0,3}?(?:заблокир\w+|заморо\w+|аннулир\w+|арестован\w*)",
        r"(?:на\s+вас|на\s+ваше\s+имя)\s+(?:\w+\s+){0,3}?(?:кредит\w*|займ\w*|доверенност\w+)|(?:кредит\w*|займ\w*)\s+(?:\w+\s+){0,2}?на\s+ваше\s+имя",
        r"(?:подозрительн\w+|мошенническ\w+)\s+(?:операци\w+|перевод\w*|списани\w+)",
        r"(?:шот\w*|карта\w*|есепшот\w*)\s+(?:\w+\s+){0,2}?бұғатта\w+|қылмыстық\s+іс|сіздің\s+атыңызға\s+(?:\w+\s+){0,2}?(?:несие|кредит)\w*",
        r"(?:account|card)\s+(?:\w+\s+){0,3}?(?:blocked|suspended|frozen|locked)|(?:you\s+(?:will|could)\s+be\s+)?arrest(?:ed)?\b|criminal\s+case|suspicious\s+(?:activity|transaction)",
    ]),
    "family": (2, False, [
        r"(?:попал\w*|сбил\w*)\s+(?:\w+\s+){0,3}?(?:авари\w+|дтп|беду|больниц\w+|полици\w+|человек\w*)",
        r"(?:мам\w*|пап\w*|бабушк\w*|дедушк\w*|ваш\w*\s+(?:сын\w*|доч\w*|внук\w*|внучк\w*|родственник\w*))[^.!?\n]{0,60}(?:авари\w+|дтп|беда|беде|полици\w+|больниц\w+|задерж\w+)",
        r"(?:ұлыңыз|қызыңыз|немереңіз|балаңыз|туысыңыз)[^.!?\n]{0,60}(?:апат\w*|полиция\w*|аурухана\w*|қиын\w*)|(?:апатқа|апатқа\s+түс\w+|жол\s+апат\w+)",
        r"(?:mom|dad|grandma|grandpa|your\s+(?:son|daughter|grandson|relative))[^.!?\n]{0,60}(?:accident|trouble|jail|hospital|arrested)",
    ]),
    "prize": (2, False, [
        r"(?:вы\s+)?(?:выигра\w+|стали\s+победител\w+)|(?:получите|ваш)\s+(?:\w+\s+){0,2}?(?:приз|выигрыш|компенсаци\w+)",
        r"(?:гарантирован\w+|пассивн\w+|стабильн\w+)\s+(?:доход\w*|прибыл\w+|заработ\w+)|удво\w+\s+(?:\w+\s+){0,2}?(?:деньг\w+|вложени\w+|сумм\w+)",
        r"ұтып\s+алды\w*|ұтыс\w*|жүлде\w*|кепілді\s+(?:табыс|пайда|кіріс)\w*",
        r"you(?:'ve|\s+have)?\s+won|claim\s+your\s+(?:prize|reward)|guaranteed\s+(?:income|profit|returns?)|double\s+your\s+money",
    ]),
    "urgency": (1, False, [
        r"\b(?:срочно|немедленно|прямо\s+сейчас|сейчас\s+же|быстрее|поторопи\w+|как\s+можно\s+скорее|нет\s+времени|осталось\s+\w+\s+минут\w*)",
        r"(?:в\s+течение|через)\s+(?:\w+\s+)?(?:минут\w*|часа|часов)",
        r"(?:объяснять|объяснить)\s+некогда|некогда\s+объяснять|(?:бумаги|документы)\s+(?:\w+\s+){0,2}?потом",
        r"\b(?:тез\s*арада|дереу|шұғыл|қазір\s+(?:тез|бірден)|тезірек|тез\s+болыңыз|уақыт\s+жоқ)",
        r"\b(?:urgent(?:ly)?|immediately|right\s+now|right\s+away|hurry|asap|no\s+time|within\s+\w+\s+(?:minutes?|hours?)|has\s+to\s+(?:be|go\s+out)\s+today)\b",
    ]),
    "link": (1, False, [
        r"(?:перейд\w+|нажм\w+|откро\w+|зайд\w+)\s+(?:\w+\s+){0,3}?(?:ссылк\w+|сайт\w*)",
        r"сілтеме\w*\s+(?:\w+\s+){0,2}?(?:өт\w+|бас\w+|аш\w+)",
        r"(?:click|follow|open|tap)\s+(?:\w+\s+){0,2}?link",
        r"https?://\S+|\b(?:bit\.ly|t\.me|wa\.me|clck\.ru|tinyurl\.com)/\S+",
    ]),
}

_COMPILED = {
    key: (weight, critical, [re.compile(p, re.IGNORECASE) for p in patterns])
    for key, (weight, critical, patterns) in RULES.items()
}

# "не сообщайте код", "never share the code": the request is negated, so it is advice.
_NEGATION = re.compile(
    r"(?:\bне|\bникому\s+не|\bникогда\s+не|don'?t|do\s+not|never|not\s+to)\s+(?:\w+\s+)?$",
    re.IGNORECASE,
)
_NEGATED_KK = re.compile(r"(?:айтпа|жіберме|бермеңіз|хабарлама\b)", re.IGNORECASE)


_SECRET_WORD = re.compile(rf"\b(?:{_SECRET_RU}|{_SECRET_EN}|құпиясөз\w*)\b", re.IGNORECASE)
_CLAUSE_END = re.compile(r"[,.;:!?\n]")


def _is_code_warning(text, start, end):
    """True for "never tell anyone the code": honest advice, not a demand for secrecy."""
    before = _CLAUSE_END.split(text[max(0, start - 60):start])[-1]
    after = _CLAUSE_END.split(text[end:end + 60])[0]
    return bool(_SECRET_WORD.search(before + text[start:end] + after))


def _is_negated(text, start, matched):
    return bool(_NEGATION.search(text[max(0, start - 22):start]) or _NEGATED_KK.search(matched))


def analyze_talk(raw_text: str) -> dict:
    text = (raw_text or "").replace("\u00a0", " ").replace("’", "'")[:MAX_CHARS]
    signals = []

    for key, (weight, critical, patterns) in _COMPILED.items():
        spans = []
        for pattern in patterns:
            for match in pattern.finditer(text):
                if key in {"code", "money", "remote"} and _is_negated(text, match.start(), match.group()):
                    continue
                asks_code = any(s["key"] == "code" for s in signals)
                if key == "secrecy" and not asks_code and _is_code_warning(text, match.start(), match.end()):
                    continue
                spans.append((match.start(), match.end()))
        if not spans:
            continue

        spans.sort()
        merged = [list(spans[0])]
        for start, end in spans[1:]:
            if start <= merged[-1][1]:
                merged[-1][1] = max(merged[-1][1], end)
            else:
                merged.append([start, end])

        signals.append({
            "key": key, "weight": weight, "critical": critical,
            "spans": merged[:12],
            "quotes": [text[a:b].strip() for a, b in merged[:3]],
        })

    signals.sort(key=lambda s: -s["weight"])
    score = sum(s["weight"] for s in signals)
    critical = any(s["critical"] for s in signals)

    if (critical and score >= 4) or score >= 6:
        level = "high"
    elif score >= 2:
        level = "medium"
    else:
        level = "low"

    return {
        "level": level,
        "score": score,
        "signals": signals,
        "words": len(re.findall(r"\w+", text)),
        "text": text,
    }
