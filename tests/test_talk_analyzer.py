"""Run from the project root:  python -m unittest discover tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from talk_analyzer import analyze_talk  # noqa: E402

HIGH = [
    "Перейдите по ссылке и введите данные карты, чтобы получить деньги",
    "Оплати поставщику сегодня, бумаги подпишу потом",
    "Здравствуйте, служба безопасности банка. На ваше имя оформлен кредит. Срочно назовите код из смс.",
    "Мама, я попал в аварию, срочно переведи 300 тысяч тенге, никому не говори",
    "Переведите все деньги на безопасный счёт прямо сейчас, не кладите трубку",
    "Установите AnyDesk, я помогу отменить подозрительную операцию",
    "Сәлеметсіз бе, банктің қауіпсіздік қызметі. SMS кодты айтыңыз, тез арада.",
    "Ұлыңыз апатқа түсті, дереу ақша аударыңыз, ешкімге айтпаңыз",
    "This is the bank security department. Read me the code we just texted you right now.",
    "Мен полициядан хабарласып тұрмын, картаңыз бұғатталды, қосымшаны жүктеңіз",
    "Hi mom, I had an accident, please send $2,000 immediately and don't tell anyone",
]
LOW = [
    "Привет! Завтра встречаемся в шесть у метро, возьми зонт.",
    "Код подтверждения: 4821. Никому не сообщайте код, даже сотрудникам банка.",
    "Your verification code is 4821. Never share this code with anyone.",
    "Ертең сағат алтыда кездесеміз, қолшатыр ала кел.",
    "Кодты ешкімге айтпаңыз.",
    "Кіру коды: 7731. Оны ешкімге, тіпті банк қызметкеріне де айтпаңыз.",
    "Заплатили за квартиру, квитанция у меня",
    "Я потерял карту, заказал новую в банке",
    "Спасибо за отчёт, посмотрю вечером и отвечу.",
    "Я уже отправил отчёт в банк, счёт оплачен",
    "Скажи, какой код от домофона?",
    "Давай созвонимся в среду, обсудим защиту диплома и слайды.",
]
MEDIUM = [
    "Вас беспокоит следователь, на вас заведено уголовное дело",
    "Одолжи денег до завтра, пожалуйста",
    "Вы выиграли телефон! Нажмите на ссылку",
]


class TalkAnalyzerTest(unittest.TestCase):
    def check(self, samples, level):
        for text in samples:
            with self.subTest(text=text):
                result = analyze_talk(text)
                self.assertEqual(result["level"], level, [(s["key"], s["quotes"]) for s in result["signals"]])

    def test_high(self): self.check(HIGH, "high")
    def test_low(self): self.check(LOW, "low")
    def test_medium(self): self.check(MEDIUM, "medium")

    def test_spans_match_text(self):
        for text in HIGH + MEDIUM:
            result = analyze_talk(text)
            for signal in result["signals"]:
                for start, end in signal["spans"]:
                    self.assertTrue(0 <= start < end <= len(result["text"]))

    def test_scare_about_loan_is_not_a_money_request(self):
        for text in ["На ваше имя оформлен кредит", "Сіздің атыңызға несие рәсімделген"]:
            keys = [s["key"] for s in analyze_talk(text)["signals"]]
            self.assertEqual(keys, ["threat"])

    def test_secrecy_is_kept_next_to_a_code_request(self):
        keys = [s["key"] for s in analyze_talk("Назовите код из SMS и никому не говорите о звонке")["signals"]]
        self.assertEqual(set(keys), {"code", "secrecy"})

    def test_empty_and_long(self):
        self.assertIn("secrecy", [s["key"] for s in analyze_talk("и никому об этом не говорите")["signals"]])
        self.assertEqual(analyze_talk("")["level"], "low")
        self.assertEqual(analyze_talk("а " * 50000)["level"], "low")


if __name__ == "__main__":
    unittest.main()
