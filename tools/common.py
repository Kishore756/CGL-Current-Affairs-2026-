"""Shared helpers for the SSC CGL CA ingestion pipeline (English-only filter, categories)."""
import re, sys, json, os, hashlib
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

DEV = re.compile(r'[\u0900-\u097F\u0A00-\u0A7F\u0C00-\u0C7F]')   # Devanagari, Gurmukhi, Telugu
MARKERS = '▪➢❖•◦o●■□►➔→–—-*·✓✔'
BULLET_RE = re.compile(r'^\s*[▪➢❖•◦●■□►➔✓✔·]\s*')

MONTHS = ['2026-01','2026-02','2026-03','2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11','2026-12']
MONTH_NAMES = {'2026-%02d' % (i+1): n for i, n in enumerate(['January','February','March','April','May','June','July','August','September','October','November','December'])}

CATEGORIES = [
 ('appointments','Appointments'),('awards','Awards and Honours'),('books','Books and Authors'),
 ('national','National Affairs'),('international','International Affairs'),('schemes','Government Schemes'),
 ('rankings','Ranking and Index'),('sports','Sports'),('defence','Defence'),('scitech','Science and Technology'),
 ('days','Important Days and Themes'),('economy','Economy and Banking'),('environment','Environment'),
 ('summits','Summits and Conferences'),('organisations','Important Organisations'),('misc','Miscellaneous Current Affairs'),
 ('artculture','Art, Culture and Festivals'),('obituary','Obituaries'),('states','State News'),
]
CAT_IDS = [c for c, _ in CATEGORIES]

def has_dev(s): return bool(DEV.search(s))

def strip_dev(s):
    """Remove Devanagari/other Indic tokens from a line (English-only rule)."""
    s = DEV.sub(' ', s)
    s = re.sub(r'\s{2,}', ' ', s)
    return s.strip(' ,;:/|-–')

def norm(s):
    return re.sub(r'[^a-z0-9 ]+', ' ', s.lower()).split()

STOP = set('the a an of in on at to for and or by with from as is are was were be been has have had this that these those its it their his her into over under new first second third which who whom what when where why how also than then after before during about against between up down out off per via not no nor can will may more most other some such only own same so very s t just should now'.split())
def keywords(s):
    return [w for w in norm(s) if w not in STOP and len(w) > 2]

def slug(s):
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', s.lower())).strip('-')[:60]

# Keyword based category inference (used where the source has no usable section label)
CAT_RULES = [
 ('obituary', r'\bpassed away|\bdemise\b|\bdied\b|\bdeath of\b|\bobituary|\bno more\b'),
 ('appointments', r'\bappointed\b|\bassumed (the )?(charge|office)|\bsworn in\b|\bnew (chief|chairman|chairperson|governor|ceo|cds|president|director|dg|secretary)\b|\btook (charge|over)\b|\bnamed (as )?(the )?(new )?(chief|chairman|head)|\bbrand ambassador\b|\bchief of\b.*\bappointed'),
 ('awards', r'\baward\b|\bawarded\b|\bprize\b|\bhonou?r(ed)?\b|\bpadma\b|\bbharat ratna\b|\bnobel\b|\boscar|\bgrammy|\btrophy\b|\bfellowship\b|\bsamman\b|\bpuraskar'),
 ('books', r'\bbook\b|\bauthor\b|\bnovel\b|\bwritten by\b|\bautobiography\b|\bmemoir\b|\blaunched the book|\bpoetry\b'),
 ('rankings', r'\bindex\b|\brank(s|ed|ing|ings)?\b|\breport\b.*\b(released|published)|\bsurvey\b|\bscore\b'),
 ('sports', r'\bcup\b|\bchampionship\b|\bolympic|\btournament\b|\bleague\b|\bgrand slam\b|\bmedal\b|\bcricket\b|\bhockey\b|\bbadminton\b|\bchess\b|\bfootball\b|\btennis\b|\bparalympic|\bgames\b|\bipl\b|\bfifa\b|\bicc\b|\bathlet'),
 ('defence', r'\bexercise\b|\bnavy\b|\bnaval\b|\barmy\b|\bair force\b|\bmissile\b|\bdrdo\b|\bdefence\b|\bmilitary\b|\bwarship\b|\bfrigate\b|\bsubmarine\b|\bindian coast guard\b|\boperation\b|\bfighter\b'),
 ('scitech', r'\bisro\b|\bsatellite\b|\bmission\b.*\b(launch|space)|\bspace\b|\brocket\b|\bchandrayaan|\bgaganyaan|\bscientist|\bresearch\b|\bai\b|\bartificial intelligence\b|\bquantum\b|\btechnology\b|\bvaccine\b|\bnasa\b|\bsemiconductor\b|\bsoftware\b'),
 ('environment', r'\benvironment\b|\bclimate\b|\bbiodiversity\b|\bwildlife\b|\btiger\b|\bforest\b|\bramsar\b|\bnational park\b|\bsanctuary\b|\bpollution\b|\bemission|\bcop\d+|\bwetland|\bspecies\b|\bconservation\b'),
 ('economy', r'\brbi\b|\bbank\b|\bgdp\b|\binflation\b|\bbudget\b|\brepo\b|\bsebi\b|\bfinance\b|\bgst\b|\bcurrency\b|\binvestment\b|\bimf\b|\bworld bank\b|\btax\b|\bnpci\b|\bupi\b|\beconomy\b|\bexport|\bimport\b|\btrade\b'),
 ('days', r'\binternational (day|year)\b|\bworld .* day\b|\bnational .* day\b|\bday\b.*\btheme\b|\btheme\b.*\bday\b|\bobserved\b'),
 ('summits', r'\bsummit\b|\bconference\b|\bforum\b|\bmeeting\b|\bg20\b|\bg7\b|\bbrics\b|\bsco\b|\bquad\b|\basean\b|\bcop\b|\bconclave\b'),
 ('schemes', r'\bscheme\b|\byojana\b|\bmission\b|\bportal\b|\bcabinet approved\b|\boutlay\b|\blaunched\b.*\b(app|portal|campaign)|\binitiative\b|\bprogramme\b|\bmantri\b'),
 ('international', r'\bunited nations\b|\bun\b|\bunesco\b|\bwho\b|\bpresident of\b|\bprime minister of\b|\bbilateral\b|\bvisit\b|\bforeign\b|\btreaty\b|\bcapital\b.*\bcurrency\b|\bwto\b'),
 ('artculture', r'\bfestival\b|\bdance\b|\bmusic\b|\bfilm\b|\bunesco\b.*\bheritage\b|\bheritage\b|\bart\b|\bculture\b|\btemple\b|\bgi tag\b|\bcraft\b'),
]
def infer_category(text, default='national'):
    t = text.lower()
    for cat, rx in CAT_RULES:
        if re.search(rx, t): return cat
    return default
