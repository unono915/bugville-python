# 버그빌 콘텐츠 원본. tools/build_content.py가 이 파일을 읽어 content/*.json을 만든다.
# 원칙(docs/문제설계.md):
#  - 버그 하나 = 고1 초보자가 실제로 자주 하는 오개념 하나 (mc)
#  - 보이는 주민 시나리오 중 적어도 하나가 그 오개념을 드러낸다 (경계값 포함)
#  - wrongFixes: 학생이 해 볼 법한 '덜 고친' 수정. 모두 시나리오에서 걸러져야 한다
#  - 숨은 주민(hidden)은 실행 후에 공개되어, 입력값에 맞춘 꼼수 코드를 걸러 낸다
#  - 의뢰(requests): 고치기를 넘어 기능을 덧붙이는 응용. partials는 흔한 미완성 답

def S(who, whoEn, ko, en, inp, expect, hidden=False, vars=None):
    s = {"who": who, "whoEn": whoEn, "label": {"ko": ko, "en": en}, "input": inp, "expect": expect}
    if hidden:
        s["hidden"] = True
    if vars is not None:
        s["vars"] = vars
    return s

def H(ko, en):
    return {"ko": ko, "en": en}

MISCONCEPTIONS = {
    # 1. 변수·자료형·연산자
    "input-is-str": {"chapter": 1, "name": H("input()은 글자를 돌려준다", "input() returns text"),
        "card": H("input()으로 받은 값은 숫자처럼 보여도 문자열이에요. 계산하려면 int()나 float()로 바꿔야 해요. 문자열에 정수를 곱하면 글자가 반복돼요.",
                  "input() always gives a string, even if it looks like a number. Convert with int() or float() before calculating. A string times an int repeats the text.")},
    "quoted-number": {"chapter": 1, "name": H("따옴표 안의 숫자는 글자", "A number in quotes is text"),
        "card": H("\"3000\"은 숫자가 아니라 글자예요. 계산에 쓸 값은 따옴표 없이 3000으로 적어요.",
                  "\"3000\" is text, not a number. Write values you calculate with as 3000, without quotes.")},
    "quote-vs-variable": {"chapter": 1, "name": H("변수 이름에 따옴표를 붙이면 글자 그대로", "Quoting a variable name prints the name"),
        "card": H("print(total)은 변수 total의 값을, print(\"total\")은 total이라는 글자 자체를 출력해요.",
                  "print(total) prints the value of total; print(\"total\") prints the word total.")},
    "int-division": {"chapter": 1, "name": H("/ 는 실수 나눗셈, // 는 몫", "/ gives a float, // gives the quotient"),
        "card": H("/ 는 항상 실수(0.5처럼)를 만들어요. 몇 상자인지처럼 몫이 필요하면 // 를 써요.",
                  "/ always makes a float (like 0.5). Use // when you need the whole quotient, like how many boxes.")},
    "mod-meaning": {"chapter": 1, "name": H("% 는 나머지", "% is the remainder"),
        "card": H("a % b 는 a를 b로 나눈 나머지예요. 상자에 담고 남은 개수를 구할 때 써요.",
                  "a % b is the remainder of a divided by b — what is left over after filling boxes.")},
    "assign-is-snapshot": {"chapter": 1, "name": H("대입은 그 순간의 값으로 계산된다", "Assignment uses the value at that moment"),
        "card": H("total = count * price 는 그 줄을 실행하는 순간의 count로 한 번 계산해요. 나중에 count가 바뀌어도 total은 저절로 바뀌지 않아요. 코드는 위에서 아래로 차례대로 실행돼요.",
                  "total = count * price is calculated once, with count's value at that moment. Changing count later does not update total. Code runs top to bottom.")},
    # 2. 입출력·형변환
    "fstring-prefix": {"chapter": 2, "name": H("f-문자열에는 f를 붙인다", "f-strings need the f"),
        "card": H("문자열 앞에 f를 붙여야 {name} 자리에 변수 값이 들어가요. f가 없으면 중괄호까지 글자 그대로 출력돼요.",
                  "Only with an f before the quotes do {name} slots get filled. Without f, the braces print as-is.")},
    "str-num-concat": {"chapter": 2, "name": H("문자열 + 숫자는 안 된다", "You can't + a string and a number"),
        "card": H("문자열끼리만 + 로 이어 붙일 수 있어요. 숫자는 str()로 바꾸거나 f-문자열을 써요.",
                  "+ only joins strings to strings. Convert numbers with str(), or use an f-string.")},
    "print-sep": {"chapter": 2, "name": H("print의 쉼표는 띄어쓰기를 넣는다", "Commas in print add spaces"),
        "card": H("print(a, b)는 a와 b 사이에 빈칸을 하나 넣어요. 빈칸 없이 붙이려면 f-문자열이나 sep=\"\"를 써요.",
                  "print(a, b) puts a space between a and b. To join without spaces, use an f-string or sep=\"\".")},
    "int-vs-float": {"chapter": 2, "name": H("int()는 소수점 글자를 못 바꾼다", "int() can't read decimal text"),
        "card": H("int(\"2.5\")는 오류가 나요. 소수점이 있는 값은 float()로 바꿔요. int(2.5)처럼 숫자를 바꾸면 소수점 아래를 버려요.",
                  "int(\"2.5\") is an error. Use float() for decimals. int(2.5) on a number drops the decimals.")},
    "input-order": {"chapter": 2, "name": H("input()은 들어온 순서대로 읽는다", "input() reads values in order"),
        "card": H("input()을 부를 때마다 다음 값을 하나씩 읽어요. 이름이 먼저 오면 첫 input()이 이름이에요.",
                  "Each input() call reads the next value. If the name comes first, the first input() is the name.")},
    # 3. 조건문
    "and-vs-or": {"chapter": 3, "name": H("and는 둘 다, or는 하나만", "and needs both, or needs one"),
        "card": H("A and B는 둘 다 참일 때만, A or B는 하나만 참이어도 참이에요. '22시 이후이거나 5시 전'처럼 밤은 or로 이어요.",
                  "A and B is true only if both are; A or B if either is. 'after 22 or before 5' needs or.")},
    "boundary-compare": {"chapter": 3, "name": H("경계값: > 와 >= 는 한 칸 차이", "Boundaries: > vs >="),
        "card": H("18시 '부터'는 >= 18, 6시 '전까지'는 < 6 이에요. 경계값 하나를 직접 넣어 보면 차이가 보여요.",
                  "'From 18' is >= 18; 'before 6' is < 6. Try the boundary value itself to see the difference.")},
    "elif-order": {"chapter": 3, "name": H("if/elif는 위에서부터 첫 참 하나만", "if/elif runs only the first true branch"),
        "card": H("if·elif는 위에서부터 검사해서 처음 참인 곳 하나만 실행해요. 더 좁은 조건(한밤)을 넓은 조건(밤)보다 먼저 써야 해요.",
                  "if/elif checks from the top and runs only the first true branch. Put the narrower condition before the broader one.")},
    "if-else-branch": {"chapter": 3, "name": H("참이면 if 쪽, 거짓이면 else 쪽", "True runs if, false runs else"),
        "card": H("조건이 참일 때 if 아래 줄이, 거짓일 때 else 아래 줄이 실행돼요.",
                  "When the condition is true the if block runs; otherwise the else block runs.")},
    # 4. for·range
    "range-end": {"chapter": 4, "name": H("range의 끝값은 포함되지 않는다", "range stops before the end value"),
        "card": H("range(1, n)은 1부터 n-1까지예요. n까지 포함하려면 range(1, n + 1)을 써요.",
                  "range(1, n) goes from 1 to n-1. To include n, use range(1, n + 1).")},
    "range-start": {"chapter": 4, "name": H("range(n)은 0부터 시작한다", "range(n) starts at 0"),
        "card": H("range(n)은 0, 1, …, n-1이에요. 1부터 세려면 range(1, n + 1)처럼 시작값을 적어요.",
                  "range(n) is 0, 1, …, n-1. To count from 1, give a start: range(1, n + 1).")},
    "init-in-loop": {"chapter": 4, "name": H("합계 변수는 반복 전에 한 번만 0으로", "Set the total to 0 once, before the loop"),
        "card": H("total = 0을 반복 안에 두면 돌 때마다 다시 0이 돼요. 누적할 변수는 반복 밖, 앞에서 한 번 만들어요.",
                  "total = 0 inside the loop resets it every time. Create the running total once, before the loop.")},
    "indent-scope": {"chapter": 4, "name": H("들여쓰기가 반복에 속하는 줄을 정한다", "Indentation decides what repeats"),
        "card": H("반복문 아래 들여 쓴 줄만 반복돼요. 마지막에 한 번만 할 일은 들여쓰기를 빼서 반복 밖에 둬요.",
                  "Only indented lines repeat. Something to do once at the end goes outside, without the indent.")},
    "accumulate": {"chapter": 4, "name": H("누적은 total = total + 값", "Accumulate with total = total + value"),
        "card": H("total = bed는 덮어쓰기예요. 더해 가려면 이전 값에 더한 total = total + bed 를 써요.",
                  "total = bed overwrites. To keep adding, use total = total + bed.")},
    # 5. while·break
    "while-update": {"chapter": 5, "name": H("while 조건에 쓰는 변수를 반복 안에서 바꾼다", "Change the loop variable inside while"),
        "card": H("while은 조건이 참인 동안 계속 돌아요. 조건 속 변수(count)를 반복 안에서 바꾸지 않으면 영원히 멈추지 않아요.",
                  "while repeats as long as its condition is true. If the variable in the condition never changes inside the loop, it never stops.")},
    "loop-off-by-one": {"chapter": 5, "name": H("반복 횟수: < 와 <= 는 한 번 차이", "Loop count: < vs <= differ by one"),
        "card": H("count가 0부터 시작하면 while count < n 은 정확히 n번 돌아요. <= 를 쓰면 n+1번이에요.",
                  "Starting from 0, while count < n runs exactly n times; <= runs n+1 times.")},
    "while-meaning": {"chapter": 5, "name": H("while은 '~하는 동안'이지 '~할 때까지'가 아니다", "while means 'as long as', not 'until'"),
        "card": H("while 조건은 계속할 조건이에요. '울린 횟수가 시각보다 적은 동안' 울리므로 count < hour 예요.",
                  "The while condition is the condition to keep going: ring while count < hour.")},
    # 6. 리스트
    "index-zero": {"chapter": 6, "name": H("리스트 번호는 0부터", "List indexes start at 0"),
        "card": H("line[0]이 맨 앞 사람이에요. line[:2]는 0번, 1번 두 사람이에요.",
                  "line[0] is the first person. line[:2] is indexes 0 and 1.")},
    "append-returns-none": {"chapter": 6, "name": H("append는 리스트를 바꾸고 None을 돌려준다", "append changes the list and returns None"),
        "card": H("line.append(x)는 line 자체를 바꿔요. line = line.append(x)라고 쓰면 line에 None이 들어가요.",
                  "line.append(x) changes line itself. line = line.append(x) stores None in line.")},
    "append-vs-insert": {"chapter": 6, "name": H("append는 맨 뒤, insert(0, x)는 맨 앞", "append adds to the end; insert(0, x) to the front"),
        "card": H("append는 항상 맨 뒤에 붙여요. 원하는 자리에 넣으려면 insert(번호, 값)을 써요.",
                  "append always adds at the end. Use insert(index, value) to put it elsewhere.")},
    "slice-end": {"chapter": 6, "name": H("슬라이스 [a:b]는 b 앞까지", "A slice [a:b] stops before b"),
        "card": H("line[:2]와 line[2:]는 겹치지도 빠지지도 않고 정확히 나뉘어요. 끝 번호는 포함되지 않아요.",
                  "line[:2] and line[2:] split the list exactly, with no overlap and no gap. The end index is excluded.")},
    "list-plus": {"chapter": 6, "name": H("리스트 + 는 리스트끼리", "+ joins lists to lists"),
        "card": H("리스트에 + 로 붙이려면 [late]처럼 리스트로 감싸야 해요. list(\"나리\")는 ['나', '리']로 글자를 쪼개요.",
                  "To + onto a list, wrap the value: [late]. list(\"abc\") splits a string into letters.")},
    # 7. 딕셔너리
    "missing-key": {"chapter": 7, "name": H("없는 키를 [ ]로 꺼내면 오류", "Reading a missing key with [ ] fails"),
        "card": H("stock[item]은 키가 없으면 KeyError예요. stock.get(item, 0)은 없을 때 0을 돌려줘요.",
                  "stock[item] raises KeyError for a missing key. stock.get(item, 0) returns 0 instead.")},
    "key-literal": {"chapter": 7, "name": H("stock[\"item\"]과 stock[item]은 다르다", "stock[\"item\"] is not stock[item]"),
        "card": H("따옴표를 붙이면 'item'이라는 글자 키가 돼요. 변수 item에 든 물건 이름을 키로 쓰려면 따옴표를 빼요.",
                  "Quotes make the literal key 'item'. To use the name stored in item, drop the quotes.")},
    "update-dict": {"chapter": 7, "name": H("딕셔너리 값을 바꾸려면 stock[키] = 값", "Change a dict value with stock[key] = value"),
        "card": H("have = have - want는 변수 have만 바꿔요. 장부(stock)를 바꾸려면 stock[item] = … 으로 다시 적어야 해요.",
                  "have = have - want only changes have. To change the dict, assign stock[item] = ….")},
    "get-default": {"chapter": 7, "name": H("get(키)는 없으면 None", "get(key) gives None when missing"),
        "card": H("stock.get(item)은 키가 없으면 None이에요. 숫자 계산을 하려면 get(item, 0)처럼 기본값을 숫자로 줘요.",
                  "stock.get(item) returns None for a missing key. Give a numeric default: get(item, 0).")},
    # 8. 문자열
    "str-immutable": {"chapter": 8, "name": H("문자열 메서드는 새 문자열을 돌려준다", "String methods return a new string"),
        "card": H("text.upper()는 text를 바꾸지 않고 바뀐 새 문자열을 돌려줘요. text = text.upper()처럼 다시 저장해야 해요.",
                  "text.upper() doesn't change text; it returns a new string. Save it: text = text.upper().")},
    "method-order": {"chapter": 8, "name": H("다듬는 순서가 결과를 바꾼다", "The order of steps changes the result"),
        "card": H("빈칸을 -로 바꾸기 전에 strip()으로 양 끝 빈칸을 먼저 지워야 해요. 순서를 바꾸면 끝의 빈칸까지 -가 돼요.",
                  "Strip the ends before replacing spaces with -, or the edge spaces turn into - too.")},
    "replace-args": {"chapter": 8, "name": H("replace(찾을 것, 바꿀 것)", "replace(old, new)"),
        "card": H("text.replace(\" \", \"-\")는 빈칸을 찾아 -로 바꿔요. 두 값의 순서가 바뀌면 반대로 동작해요.",
                  "text.replace(\" \", \"-\") finds spaces and makes them -. Swap the arguments and it does the reverse.")},
    "method-parens": {"chapter": 8, "name": H("메서드는 ()를 붙여야 실행된다", "Methods run only with ()"),
        "card": H("text.upper는 기능 그 자체이고, text.upper()라고 써야 실행돼요.",
                  "text.upper is the method itself; text.upper() runs it.")},
    "strip-sides": {"chapter": 8, "name": H("strip은 양쪽, lstrip은 왼쪽만", "strip trims both sides, lstrip only the left"),
        "card": H("strip()은 양 끝, lstrip()은 왼쪽, rstrip()은 오른쪽 빈칸만 지워요.",
                  "strip() trims both ends, lstrip() the left, rstrip() the right.")},
    # 9. 함수
    "print-vs-return": {"chapter": 9, "name": H("print는 보여 줄 뿐, return이 값을 돌려준다", "print shows; return gives back"),
        "card": H("함수 안의 print는 화면에 보여 주기만 해요. 함수를 부른 곳에서 값을 쓰려면 return으로 돌려줘야 해요.",
                  "print inside a function only shows text. To use the value where you called it, return it.")},
    "missing-return": {"chapter": 9, "name": H("return이 없으면 None", "No return means None"),
        "card": H("계산만 하고 return하지 않은 함수는 None을 돌려줘요.",
                  "A function that calculates but never returns gives None.")},
    "arg-order": {"chapter": 9, "name": H("인자는 매개변수 순서대로 들어간다", "Arguments fill parameters in order"),
        "card": H("can_cross(weight, limit)를 can_cross(100, w)로 부르면 weight에 100이 들어가요. 정의한 순서대로 넘겨요.",
                  "can_cross(weight, limit) called as can_cross(100, w) puts 100 into weight. Pass values in the defined order.")},
    "local-scope": {"chapter": 9, "name": H("함수 안의 변수는 함수 밖에서 못 쓴다", "Function variables don't exist outside"),
        "card": H("매개변수 weight는 can_cross 안에서만 있어요. 함수 밖에서는 그 값을 담은 변수(w)를 써요.",
                  "The parameter weight only exists inside can_cross. Outside, use the variable that holds it (w).")},
    # 응용(의뢰)에서 기르는 힘
    "extend-formula": {"chapter": 1, "name": H("필요한 값이 준비된 뒤에 계산한다", "Calculate after the values exist"), "skill": True,
        "card": H("새 계산은 필요한 변수(boxes)가 만들어진 줄 아래에 둬야 해요.", "Put new calculations below the lines that create what they need.")},
    "extend-input": {"chapter": 2, "name": H("새 입력을 알맞은 순서에 받는다", "Read new input in the right order"), "skill": True,
        "card": H("입력이 들어오는 순서대로 input()을 배치해요.", "Place input() calls in the order values arrive.")},
    "combine-conditions": {"chapter": 3, "name": H("조건을 조합하고 순서를 정한다", "Combine conditions in the right order"), "skill": True,
        "card": H("새 조건이 기존 조건(한밤)을 덮어쓰지 않도록 elif 순서와 and를 생각해요.", "Order elif branches and use and so a new rule doesn't override existing ones.")},
    "range-step": {"chapter": 4, "name": H("range(시작, 끝, 간격)", "range(start, stop, step)"), "skill": True,
        "card": H("range(2, n + 1, 2)는 2, 4, 6, …처럼 2씩 건너뛰어요. 반복 안에서 % 2로 걸러도 돼요.", "range(2, n + 1, 2) counts 2, 4, 6, …; or filter with % 2 inside the loop.")},
    "break-condition": {"chapter": 5, "name": H("멈출 조건을 알맞은 때에 검사한다", "Check the stop condition at the right time"), "skill": True,
        "card": H("시각을 12시간제로 바꾸기 전에 밤인지 판단해 둬야 해요. 값이 바뀌기 전에 필요한 정보를 저장해요.", "Decide 'night' before converting to 12-hour time. Save information before you change the value.")},
    "list-ops": {"chapter": 6, "name": H("리스트를 원하는 자리에서 다룬다", "Work with lists at the right position"), "skill": True,
        "card": H("insert(0, x)로 맨 앞에 넣고, len()으로 개수를 세요.", "insert(0, x) puts x first; len() counts items.")},
    "dict-accumulate": {"chapter": 7, "name": H("딕셔너리에 값을 더해 간다", "Add up values in a dict"), "skill": True,
        "card": H("stock[item] = stock.get(item, 0) + qty 한 줄로 '있으면 더하고 없으면 새로' 처리해요.", "stock[item] = stock.get(item, 0) + qty adds to an existing count or starts a new one.")},
    "slice-limit": {"chapter": 8, "name": H("슬라이스로 길이를 맞춘다", "Trim length with slices"), "skill": True,
        "card": H("text[:7]은 앞 7글자예요. '최대 8칸'처럼 경계가 있으면 딱 8칸일 때를 꼭 확인해요.", "text[:7] is the first 7 characters. With a limit like 8, test exactly 8.")},
    "write-function": {"chapter": 9, "name": H("함수를 직접 만들고 return한다", "Write a function that returns"), "skill": True,
        "card": H("def로 함수를 만들고, 조건에 따라 알맞은 값을 return해요.", "Define with def and return the right value for each case.")},
}

BUILDINGS = []

# ---------------------------------------------------------------- 1. 빵집
BAKERY = """# 빵집 계산대: 빵값과 상자 포장을 계산한다 (한 상자에 빵 4개)
price = 3000
count = int(input())
total = count * price
boxes = count // 4
left = count % 4
print(total)
print(boxes, left)
"""
BUILDINGS.append({
    "id": "bakery", "chapter": 1, "spot": "bakery", "icon": "🍞",
    "name": H("빵집", "Bakery"), "chapterName": H("변수·자료형·연산자", "Variables & operators"),
    "code": BAKERY,
    "ambient": [{"input": ["2"]}],
    "scenarios": [
        S("토리", "Tori", "빵 2개", "2 loaves", ["2"], "6000\n0 2"),
        S("모모", "Momo", "빵 5개", "5 loaves", ["5"], "15000\n1 1"),
        S("보리", "Bori", "빵 8개", "8 loaves", ["8"], "24000\n2 0"),
        S("하루", "Haru", "빵 0개", "0 loaves", ["0"], "0\n0 0"),
        S("나리", "Nari", "빵 7개", "7 loaves", ["7"], "21000\n1 3", hidden=True),
    ],
    "bugs": [
        {"id": "no-int", "mc": "input-is-str", "find": "count = int(input())", "replace": "count = input()",
         "symptom": H("빵 2개를 계산하자 계산대가 오류를 내며 멈췄어요!", "The till crashed with an error when ringing up 2 loaves!"),
         "hints": [H("오류는 boxes = count // 4 줄에서 났어요. count 안에 든 값은 숫자일까요, 글자일까요?", "The error is on boxes = count // 4. Is the value in count a number or text?"),
                   H("문자열 \"2\"에 3000을 곱하면 \"2\"가 3000번 반복돼요. int()로 정수로 바꿔 보세요.", "\"2\" * 3000 repeats the text. Convert with int().")],
         "wrongFixes": [{"note": "float로 바꿈 → 6000.0", "find": "count = input()", "replace": "count = float(input())"},
                        {"note": "총액 줄만 int로 감쌈 → 상자 계산은 여전히 글자", "find": "total = count * price", "replace": "total = int(count) * price"}]},
        {"id": "str-price", "mc": "quoted-number", "find": "price = 3000", "replace": "price = \"3000\"",
         "symptom": H("영수증에 3000이 줄줄이 찍혀 나와요!", "The receipt prints 3000 over and over!"),
         "hints": [H("영수증에 300030003000…이 찍혀요. 가격 값은 숫자일까요, 글자일까요?", "It prints 300030003000…. Is the price a number or text?"),
                   H("\"3000\"처럼 따옴표로 감싸면 글자예요. 따옴표를 빼 보세요.", "Quotes make \"3000\" text. Remove them.")],
         "wrongFixes": [{"note": "실수로 바꿈 → 6000.0", "find": "price = \"3000\"", "replace": "price = 3000.0"}]},
        {"id": "print-literal", "mc": "quote-vs-variable", "find": "print(total)", "replace": "print(\"total\")",
         "symptom": H("영수증에 금액 대신 'total'이라고만 써 있어요.", "The receipt just says 'total'."),
         "hints": [H("영수증에 total이라는 글자가 그대로 찍혀요. 따옴표는 무슨 뜻일까요?", "It prints the word total. What do the quotes mean?"),
                   H("변수의 값을 출력하려면 print(total)처럼 따옴표 없이 써요.", "To print a variable's value, write print(total) without quotes.")],
         "wrongFixes": [{"note": "첫 손님 금액을 직접 적음", "find": "print(\"total\")", "replace": "print(6000)"}]},
        {"id": "slash", "mc": "int-division", "find": "boxes = count // 4", "replace": "boxes = count / 4",
         "symptom": H("상자가 0.5개 나왔대요. 반쪽짜리 상자라니!", "Half a box? That's not a thing!"),
         "hints": [H("상자 수에 소수점이 생겼어요. / 와 // 는 무엇이 다를까요?", "The box count has a decimal point. How do / and // differ?"),
                   H("몫만 필요할 때는 // 를 써요. 7 // 4 는 1이에요.", "Use // for the whole quotient: 7 // 4 is 1.")],
         "wrongFixes": [{"note": "round로 반올림 → 7개일 때 2상자", "find": "boxes = count / 4", "replace": "boxes = round(count / 4)"}]},
        {"id": "mod", "mc": "mod-meaning", "find": "left = count % 4", "replace": "left = count // 4",
         "symptom": H("상자에 못 담은 빵 개수가 엉터리예요.", "The leftover loaf count is nonsense."),
         "hints": [H("남은 빵은 '4로 나눈 나머지'예요. 어떤 연산자가 나머지를 구할까요?", "Leftovers are the remainder after dividing by 4. Which operator gives that?"),
                   H("% 는 나머지, // 는 몫이에요.", "% gives the remainder; // gives the quotient.")],
         "wrongFixes": [{"note": "개수에서 상자 수를 뺌", "find": "left = count // 4", "replace": "left = count - boxes"}]},
        {"id": "order", "mc": "assign-is-snapshot", "find": "count = int(input())\ntotal = count * price",
         "replace": "count = 0\ntotal = count * price\ncount = int(input())",
         "symptom": H("빵을 잔뜩 샀는데 0원이래요. 공짜인가요?", "I bought lots of bread and it says 0. Free?"),
         "hints": [H("total을 계산하는 순간 count에는 어떤 값이 들어 있을까요?", "What is count at the moment total is calculated?"),
                   H("코드는 위에서 아래로 실행돼요. 손님의 개수를 먼저 읽고, 그 다음에 total을 계산해야 해요.", "Code runs top to bottom. Read the count first, then calculate total.")],
         "wrongFixes": [{"note": "처음 값을 1로 바꿈", "find": "count = 0", "replace": "count = 1"}]},
    ],
    "requests": [
        {"id": "box-fee", "mc": "extend-formula",
         "title": H("상자 포장비", "Box fee"),
         "brief": H("빵집 주인: \"상자 하나마다 포장비 500원을 총액에 더해 주세요!\"", "Baker: \"Add a 500 fee for every box to the total!\""),
         "starter": BAKERY.replace("print(total)\n", "# 의뢰: 상자 하나마다 포장비 500원을 총액(total)에 더해 주세요\nprint(total)\n"),
         "solution": BAKERY.replace("print(total)\n", "total = total + boxes * 500\nprint(total)\n"),
         "scenarios": [
             S("토리", "Tori", "빵 2개", "2 loaves", ["2"], "6000\n0 2"),
             S("모모", "Momo", "빵 5개", "5 loaves", ["5"], "15500\n1 1"),
             S("보리", "Bori", "빵 8개", "8 loaves", ["8"], "25000\n2 0"),
             S("차차", "Chacha", "빵 9개", "9 loaves", ["9"], "28000\n2 1"),
             S("도도", "Dodo", "빵 7개", "7 loaves", ["7"], "21500\n1 3"),
             S("나리", "Nari", "빵 12개", "12 loaves", ["12"], "37500\n3 0", hidden=True)],
         "partials": [{"note": "포장비를 한 번만 더함", "code": BAKERY.replace("print(total)\n", "total = total + 500\nprint(total)\n")},
                      {"note": "boxes를 만들기 전에 계산", "code": BAKERY.replace("total = count * price\n", "total = count * price + boxes * 500\n")},
                      {"note": "상자 수를 반올림으로 계산", "code": BAKERY.replace("print(total)\n", "total = total + round(count / 4) * 500\nprint(total)\n")}],
         "hints": [H("상자가 몇 개인지 알려 주는 변수는 무엇일까요?", "Which variable knows how many boxes there are?"),
                   H("boxes가 만들어진 다음 줄에 total = total + boxes * 500 처럼 더해요.", "After boxes exists, add total = total + boxes * 500.")]},
    ],
})

# ---------------------------------------------------------------- 2. 우체국
POST = """# 우체국 소포 접수: 이름과 무게(kg)를 받아 요금을 알려 준다
# 요금 = 기본 2000원 + 1kg마다 500원 (소수점 아래 원은 버림)
name = input()
weight = float(input())
fee = 2000 + int(weight * 500)
print(f"{name}님, 요금은 {fee}원입니다.")
"""
BUILDINGS.append({
    "id": "post", "chapter": 2, "spot": "post", "icon": "📮",
    "name": H("우체국", "Post office"), "chapterName": H("입출력·형변환", "Input/output"),
    "code": POST,
    "ambient": [{"input": ["토리", "2.5"]}],
    "scenarios": [
        S("토리", "Tori", "토리 · 2.5kg", "Tori · 2.5kg", ["토리", "2.5"], "토리님, 요금은 3250원입니다."),
        S("모모", "Momo", "모모 · 1kg", "Momo · 1kg", ["모모", "1"], "모모님, 요금은 2500원입니다."),
        S("하루", "Haru", "하루 · 0.4kg", "Haru · 0.4kg", ["하루", "0.4"], "하루님, 요금은 2200원입니다."),
        S("나리", "Nari", "나리 · 10kg", "Nari · 10kg", ["나리", "10"], "나리님, 요금은 7000원입니다.", hidden=True),
    ],
    "bugs": [
        {"id": "no-f", "mc": "fstring-prefix", "find": "print(f\"{name}", "replace": "print(\"{name}",
         "symptom": H("안내문에 {name}, {fee}가 그대로 찍혀 나와요.", "The notice literally says {name} and {fee}."),
         "hints": [H("중괄호 자리에 값이 들어가지 않았어요. 이런 문자열에는 앞에 무엇이 필요했죠?", "The braces weren't filled in. What does this kind of string need in front?"),
                   H("f\"…{name}…\"처럼 따옴표 앞에 f를 붙여요.", "Put f before the quotes: f\"…{name}…\".")],
         "wrongFixes": [{"note": "f를 닫는 따옴표 뒤에 붙임", "find": "원입니다.\")", "replace": "원입니다.\"f)"}]},
        {"id": "concat", "mc": "str-num-concat", "find": "print(f\"{name}님, 요금은 {fee}원입니다.\")",
         "replace": "print(name + \"님, 요금은 \" + fee + \"원입니다.\")",
         "symptom": H("안내 기계가 멈춰 버렸어요. 오류가 났대요!", "The notice machine crashed with an error!"),
         "hints": [H("오류 메시지를 읽어 보세요. 글자에 무엇을 더하려 했나요?", "Read the error. What did you try to add to text?"),
                   H("fee는 숫자예요. str(fee)로 바꾸거나 f-문자열을 써요.", "fee is a number. Use str(fee) or an f-string.")],
         "wrongFixes": [{"note": "str()을 썼지만 빈칸이 하나 더 들어감", "find": "+ fee +", "replace": "+ str(fee) + \" \" +"}]},
        {"id": "comma", "mc": "print-sep", "find": "print(f\"{name}님, 요금은 {fee}원입니다.\")",
         "replace": "print(name, \"님, 요금은\", fee, \"원입니다.\")",
         "symptom": H("'토리 님'처럼 이상한 곳에 빈칸이 생겨요.", "There are odd spaces, like 'Tori 님'."),
         "hints": [H("print에 쉼표로 여러 값을 주면 사이에 무엇이 들어갈까요?", "What does print put between comma-separated values?"),
                   H("쉼표는 빈칸을 넣어요. f-문자열로 한 덩어리로 만들어요.", "Commas add spaces. Build one f-string instead.")],
         "wrongFixes": [{"note": "sep=\"\"로 빈칸을 모두 없앰", "find": "\"원입니다.\")", "replace": "\"원입니다.\", sep=\"\")"}]},
        {"id": "int-weight", "mc": "int-vs-float", "find": "weight = float(input())", "replace": "weight = int(input())",
         "symptom": H("2.5kg 소포를 올리자 저울이 고장 났어요!", "The scale broke on a 2.5kg parcel!"),
         "hints": [H("1kg 소포는 되는데 2.5kg은 안 돼요. 소수점이 있는 글자를 int()가 바꿀 수 있을까요?", "1kg works but 2.5kg doesn't. Can int() read decimal text?"),
                   H("소수점이 있는 값은 float()로 바꿔요.", "Use float() for decimal values.")],
         "wrongFixes": [{"note": "float로 읽은 뒤 다시 int로 잘라 버림", "find": "weight = int(input())", "replace": "weight = int(float(input()))"}]},
        {"id": "order", "mc": "input-order", "find": "name = input()\nweight = float(input())",
         "replace": "weight = float(input())\nname = input()",
         "symptom": H("손님이 이름부터 말했는데, 저울이 이름을 무게로 읽으려다 고장 났어요.", "The customer said their name first, and the scale tried to weigh it."),
         "hints": [H("주민은 이름을 먼저, 무게를 나중에 말해요. 첫 input()은 무엇을 읽나요?", "Villagers say the name first. What does the first input() read?"),
                   H("input() 줄의 순서를 들어오는 순서와 맞춰요.", "Order the input() lines the way values arrive.")],
         "wrongFixes": [{"note": "float만 지움", "find": "weight = float(input())", "replace": "weight = input()"}]},
    ],
    "requests": [
        {"id": "address", "mc": "extend-input",
         "title": H("받는 곳 적기", "Destination"),
         "brief": H("우체국장: \"무게 다음에 받는 곳도 물어보고, 둘째 줄에 '→ 받는 곳'을 출력해 주세요.\" (화살표 →는 코드 주석에서 복사해 쓰세요)", "Postmaster: \"After the weight, ask where it goes and print '→ place' on a second line.\""),
         "starter": POST + "# 의뢰: 무게 다음에 받는 곳을 입력받아, 둘째 줄에 → 받는 곳 을 출력해 주세요\n",
         "solution": POST.replace("weight = float(input())\n", "weight = float(input())\nplace = input()\n") + "print(f\"→ {place}\")\n",
         "scenarios": [
             S("토리", "Tori", "토리 · 2.5kg · 숲마을", "Tori · 2.5kg · Forest", ["토리", "2.5", "숲마을"], "토리님, 요금은 3250원입니다.\n→ 숲마을"),
             S("모모", "Momo", "모모 · 1kg · 바닷가", "Momo · 1kg · Seaside", ["모모", "1", "바닷가"], "모모님, 요금은 2500원입니다.\n→ 바닷가"),
             S("나리", "Nari", "나리 · 4kg · 언덕", "Nari · 4kg · Hill", ["나리", "4", "언덕"], "나리님, 요금은 4000원입니다.\n→ 언덕", hidden=True)],
         "partials": [{"note": "받는 곳을 이름보다 먼저 읽음", "code": POST.replace("name = input()\n", "place = input()\nname = input()\n") + "print(f\"→ {place}\")\n"},
                      {"note": "f를 빠뜨림", "code": POST.replace("weight = float(input())\n", "weight = float(input())\nplace = input()\n") + "print(\"→ {place}\")\n"}],
         "hints": [H("받는 곳은 세 번째로 들어오는 값이에요.", "The place is the third value to arrive."),
                   H("weight 다음 줄에 place = input()을 두고, 마지막에 print(f\"→ {place}\")를 써요.", "Read place = input() after weight, then print(f\"→ {place}\").")]},
    ],
})

# ---------------------------------------------------------------- 3. 가로등
LAMP = """# 가로등 밝기 (hour: 0~23시)
hour = int(input())
if hour >= 22 or hour < 5:
    print("BRIGHT")
elif hour >= 18 or hour < 6:
    print("ON")
else:
    print("OFF")
"""
LAMP_SC = [
    S("정오", "Noon", "12시", "12:00", ["12"], "OFF"),
    S("오후", "Afternoon", "17시", "17:00", ["17"], "OFF"),
    S("해질녘", "Dusk", "18시", "18:00", ["18"], "ON"),
    S("한밤", "Late night", "22시", "22:00", ["22"], "BRIGHT"),
    S("새벽", "Small hours", "4시", "04:00", ["4"], "BRIGHT"),
    S("동틀녘", "Dawn", "5시", "05:00", ["5"], "ON"),
    S("아침", "Morning", "6시", "06:00", ["6"], "OFF"),
    S("저녁", "Evening", "21시", "21:00", ["21"], "ON", hidden=True),
    S("자정", "Midnight", "0시", "00:00", ["0"], "BRIGHT", hidden=True),
]
BUILDINGS.append({
    "id": "lamp", "chapter": 3, "spot": "lamp", "icon": "💡",
    "name": H("가로등 거리", "Lamp street"), "chapterName": H("조건문", "if / elif / else"),
    "code": LAMP,
    "ambient": [{"input": [str(h)]} for h in range(24)],
    "scenarios": LAMP_SC,
    "bugs": [
        {"id": "and-or", "mc": "and-vs-or", "find": "if hour >= 22 or hour < 5:", "replace": "if hour >= 22 and hour < 5:",
         "symptom": H("한밤중에도 가로등이 환해지지 않아요.", "The lamps never go bright late at night."),
         "hints": [H("22시 이후이면서 동시에 5시 전인 시각이 있을까요?", "Is any hour both after 22 and before 5?"),
                   H("둘 중 하나만 맞아도 되면 or를 써요.", "If either one is enough, use or.")],
         "wrongFixes": [{"note": "범위를 22시 하나로 좁힘", "find": "if hour >= 22 and hour < 5:", "replace": "if hour == 22:"}]},
        {"id": "gt", "mc": "boundary-compare", "find": "elif hour >= 18", "replace": "elif hour > 18",
         "symptom": H("해 질 녘 6시에 거리가 깜깜해요.", "It's pitch dark at 6 PM."),
         "hints": [H("18시에 켜져야 해요. 18 > 18 은 참일까요?", "Lamps must be on at 18. Is 18 > 18 true?"),
                   H("'18시부터'는 >= 18 이에요.", "'From 18' is >= 18.")],
         "wrongFixes": [{"note": "17로 당김 → 17시에도 켜짐", "find": "elif hour > 18", "replace": "elif hour >= 17"},
                        {"note": "13으로 당김 → 오후 내내 켜짐", "find": "elif hour > 18", "replace": "elif hour >= 13"}]},
        {"id": "le", "mc": "boundary-compare", "find": "hour < 6:", "replace": "hour <= 6:",
         "symptom": H("아침 6시인데 아직도 가로등이 켜져 있어요.", "Lamps are still on at 6 AM."),
         "hints": [H("6시에는 꺼져야 해요. 6 <= 6 은 참일까요?", "Lamps must be off at 6. Is 6 <= 6 true?"),
                   H("'6시 전까지'는 < 6 이에요.", "'Before 6' is < 6.")],
         "wrongFixes": [{"note": "7로 바꿈", "find": "hour <= 6:", "replace": "hour < 7:"}]},
        {"id": "elif-order", "mc": "elif-order",
         "find": "if hour >= 22 or hour < 5:\n    print(\"BRIGHT\")\nelif hour >= 18 or hour < 6:\n    print(\"ON\")",
         "replace": "if hour >= 18 or hour < 6:\n    print(\"ON\")\nelif hour >= 22 or hour < 5:\n    print(\"BRIGHT\")",
         "symptom": H("한밤중에도 그냥 켜지기만 하고 환해지지 않아요.", "At midnight the lamps are only ON, never BRIGHT."),
         "hints": [H("22시에는 위의 두 조건이 모두 참이에요. if/elif는 몇 개를 실행할까요?", "At 22 both conditions are true. How many branches does if/elif run?"),
                   H("처음 참인 하나만 실행돼요. 좁은 조건(한밤)을 먼저 검사해요.", "Only the first true one runs. Check the narrower one first.")],
         "wrongFixes": [{"note": "두 번째도 if로 바꿈 → 두 줄 출력", "find": "elif hour >= 22", "replace": "if hour >= 22"}]},
        {"id": "swap", "mc": "if-else-branch", "find": "    print(\"ON\")\nelse:\n    print(\"OFF\")",
         "replace": "    print(\"OFF\")\nelse:\n    print(\"ON\")",
         "symptom": H("한낮에 가로등이 켜지고 저녁엔 꺼져요!", "Lamps glow at noon and go dark in the evening!"),
         "hints": [H("저녁 조건이 참일 때 무엇을 출력하나요?", "What prints when the evening condition is true?"),
                   H("조건이 참이면 바로 아래(elif 쪽), 거짓이면 else 쪽이 실행돼요.", "True runs the block under it; false runs else.")],
         "wrongFixes": [{"note": "조건을 뒤집어 맞추려다 경계가 틀어짐", "find": "elif hour >= 18 or hour < 6:", "replace": "elif hour < 18 and hour > 6:"}]},
    ],
    "requests": [
        {"id": "rain", "mc": "combine-conditions",
         "title": H("비 오는 날", "Rainy days"),
         "brief": H("주민회: \"비 오는 날(rain)엔 어두우니 17시부터 켜 주세요. 한밤 BRIGHT는 그대로요!\"", "Council: \"On rainy days turn lamps ON from 17. Keep BRIGHT at night!\""),
         "starter": LAMP.replace("hour = int(input())\n", "hour = int(input())\nweather = input()   # \"rain\" 또는 \"sun\"\n# 의뢰: 비 오는 날(rain)에는 17시부터 ON. 한밤 BRIGHT 규칙은 그대로\n"),
         "solution": LAMP.replace("hour = int(input())\n", "hour = int(input())\nweather = input()   # \"rain\" 또는 \"sun\"\n").replace(
             "    print(\"ON\")\nelse:", "    print(\"ON\")\nelif weather == \"rain\" and hour >= 17:\n    print(\"ON\")\nelse:"),
         "scenarios": [
             S("비 오는 오후", "Rainy 17", "17시 · 비", "17:00 · rain", ["17", "rain"], "ON"),
             S("맑은 오후", "Sunny 17", "17시 · 맑음", "17:00 · sun", ["17", "sun"], "OFF"),
             S("비 오는 낮", "Rainy 16", "16시 · 비", "16:00 · rain", ["16", "rain"], "OFF"),
             S("비 오는 한밤", "Rainy 22", "22시 · 비", "22:00 · rain", ["22", "rain"], "BRIGHT"),
             S("맑은 저녁", "Sunny 18", "18시 · 맑음", "18:00 · sun", ["18", "sun"], "ON"),
             S("비 오는 정오", "Rainy noon", "12시 · 비", "12:00 · rain", ["12", "rain"], "OFF", hidden=True)],
         "partials": [
             {"note": "비만 확인함 → 낮에도 켜짐", "find": "    print(\"ON\")\nelse:", "replace": "    print(\"ON\")\nelif weather == \"rain\":\n    print(\"ON\")\nelse:"},
             {"note": "and 대신 or", "find": "    print(\"ON\")\nelse:", "replace": "    print(\"ON\")\nelif weather == \"rain\" or hour >= 17:\n    print(\"ON\")\nelse:"},
             {"note": "비 조건을 맨 위에 둠 → 한밤 BRIGHT를 덮어씀", "find": "if hour >= 22 or hour < 5:", "replace": "if weather == \"rain\" and hour >= 17:\n    print(\"ON\")\nelif hour >= 22 or hour < 5:"}],
         "hints": [H("비가 오고(and) 17시 이후일 때예요. 이 규칙이 BRIGHT보다 먼저 검사되면 어떻게 될까요?", "It's rain and after 17. What if this rule is checked before BRIGHT?"),
                   H("기존 ON 다음에 elif weather == \"rain\" and hour >= 17: 를 추가해요.", "Add elif weather == \"rain\" and hour >= 17: after the existing ON branch.")]},
    ],
})

# ---------------------------------------------------------------- 4. 꽃밭
FLOWER = """# 꽃밭 물뿌리개: 1번부터 n번 화단까지 차례로 물을 준다 (k번 화단은 물 k컵)
n = int(input())
total = 0
for bed in range(1, n + 1):
    print("water", bed)
    total = total + bed
print("total", total)
"""
def flower_out(beds):
    return "\n".join([f"water {b}" for b in beds] + [f"total {sum(beds)}"])
BUILDINGS.append({
    "id": "flower", "chapter": 4, "spot": "flower", "icon": "🌷",
    "name": H("꽃밭", "Flower beds"), "chapterName": H("for·range", "for / range"),
    "code": FLOWER,
    "ambient": [{"input": ["6"]}],
    "scenarios": [
        S("토리", "Tori", "화단 3개", "3 beds", ["3"], flower_out([1, 2, 3])),
        S("모모", "Momo", "화단 1개", "1 bed", ["1"], flower_out([1])),
        S("보리", "Bori", "화단 5개", "5 beds", ["5"], flower_out([1, 2, 3, 4, 5])),
        S("하루", "Haru", "화단 0개", "0 beds", ["0"], flower_out([])),
        S("나리", "Nari", "화단 4개", "4 beds", ["4"], flower_out([1, 2, 3, 4]), hidden=True),
    ],
    "bugs": [
        {"id": "range-end", "mc": "range-end", "find": "range(1, n + 1)", "replace": "range(1, n)",
         "symptom": H("꼭 마지막 화단만 말라 있어요.", "Only the last bed is always dry."),
         "hints": [H("화단 3개일 때 몇 번 화단까지 물을 줬나요? range(1, 3)에는 무엇이 들어 있을까요?", "With 3 beds, which bed was watered last? What is in range(1, 3)?"),
                   H("range의 끝값은 포함되지 않아요. n까지 하려면 n + 1까지 적어요.", "range stops before the end. Use n + 1 to include n.")],
         "wrongFixes": [{"note": "시작을 0으로 → 0번 화단이 생김", "find": "range(1, n)", "replace": "range(0, n + 1)"},
                        {"note": "끝을 n + 2로 → 하나 더 줌", "find": "range(1, n)", "replace": "range(1, n + 2)"}]},
        {"id": "range-start", "mc": "range-start", "find": "range(1, n + 1)", "replace": "range(n)",
         "symptom": H("있지도 않은 0번 화단에 물을 주고, 마지막 화단은 말라 있어요.", "It waters a bed 0 that doesn't exist, and the last bed is dry."),
         "hints": [H("range(3)에는 어떤 수들이 들어 있을까요?", "What numbers are in range(3)?"),
                   H("range(n)은 0부터 n-1까지예요. 1부터 n까지는 range(1, n + 1)이에요.", "range(n) is 0..n-1. For 1..n use range(1, n + 1).")],
         "wrongFixes": [{"note": "시작만 1로 → 끝이 빠짐", "find": "range(n)", "replace": "range(1, n)"}]},
        {"id": "reset-in-loop", "mc": "init-in-loop", "find": "total = 0\nfor bed in range(1, n + 1):\n",
         "replace": "for bed in range(1, n + 1):\n    total = 0\n",
         "symptom": H("물을 다 줬는데 물통 계산이 맞지 않아요. 화단이 없을 땐 아예 고장!", "The cup total is wrong, and with no beds it crashes!"),
         "hints": [H("반복이 한 바퀴 돌 때마다 total에 무슨 일이 생기나요?", "What happens to total on every pass of the loop?"),
                   H("합계는 반복 앞에서 한 번만 0으로 만들어요.", "Set total to 0 once, before the loop.")],
         "wrongFixes": [{"note": "앞에도 0을 넣었지만 반복 안의 0은 그대로", "code": FLOWER.replace("for bed in range(1, n + 1):\n", "for bed in range(1, n + 1):\n    total = 0\n")}]},
        {"id": "print-in-loop", "mc": "indent-scope", "find": "\nprint(\"total\", total)", "replace": "\n    print(\"total\", total)",
         "symptom": H("물 줄 때마다 합계 방송이 나와서 시끄러워요.", "It announces the total after every single bed!"),
         "hints": [H("합계 방송은 몇 번 나와야 하나요? 그 줄은 반복 안에 있나요, 밖에 있나요?", "How many times should the total be announced? Is that line inside the loop?"),
                   H("한 번만 할 일은 들여쓰기를 빼서 반복 밖에 둬요.", "Unindent things to do once so they sit outside the loop.")],
         "wrongFixes": []},
        {"id": "overwrite", "mc": "accumulate", "find": "total = total + bed", "replace": "total = bed",
         "symptom": H("물을 15컵 줬는데 5컵만 썼대요.", "It used 15 cups but says 5."),
         "hints": [H("total = bed 는 total에 무엇을 남기나요?", "What does total = bed leave in total?"),
                   H("이전 값에 더하려면 total = total + bed 예요.", "To add to the previous value: total = total + bed.")],
         "wrongFixes": [{"note": "bed 대신 n을 더함", "find": "total = bed", "replace": "total = total + n"}]},
    ],
    "requests": [
        {"id": "even", "mc": "range-step",
         "title": H("짝수 화단만", "Even beds only"),
         "brief": H("정원사: \"오늘은 짝수 번 화단만 물을 주고, 준 물의 합을 알려 주세요.\"", "Gardener: \"Water only even-numbered beds today and report the total.\""),
         "starter": FLOWER.replace("n = int(input())\n", "n = int(input())\n# 의뢰: 짝수 번 화단(2, 4, 6, …)에만 물을 주고 total도 그만큼만 세어 주세요\n"),
         "solution": FLOWER.replace("range(1, n + 1)", "range(2, n + 1, 2)"),
         "scenarios": [
             S("토리", "Tori", "화단 5개", "5 beds", ["5"], flower_out([2, 4])),
             S("모모", "Momo", "화단 4개", "4 beds", ["4"], flower_out([2, 4])),
             S("하루", "Haru", "화단 1개", "1 bed", ["1"], flower_out([])),
             S("보리", "Bori", "화단 6개", "6 beds", ["6"], flower_out([2, 4, 6])),
             S("나리", "Nari", "화단 7개", "7 beds", ["7"], flower_out([2, 4, 6]), hidden=True)],
         "partials": [{"note": "0부터 2씩 → 0번 화단", "code": FLOWER.replace("range(1, n + 1)", "range(0, n + 1, 2)")},
                      {"note": "끝을 n으로 → 마지막 짝수 화단이 빠짐", "code": FLOWER.replace("range(1, n + 1)", "range(2, n, 2)")}],
         "hints": [H("range에 세 번째 값(간격)을 줄 수 있어요.", "range takes a third value: the step."),
                   H("range(2, n + 1, 2)는 2, 4, … n 이하의 짝수예요.", "range(2, n + 1, 2) gives even numbers up to n.")]},
    ],
})

# ---------------------------------------------------------------- 5. 시계탑
CLOCK = """# 시계탑 종: 시각만큼 종을 울린다 (13시부터는 12를 뺀 수만큼)
hour = int(input())
if hour > 12:
    hour = hour - 12
count = 0
while count < hour:
    print("DONG")
    count = count + 1
print("rang", count)
"""
def dong(n):
    return "\n".join(["DONG"] * n + [f"rang {n}"])
BUILDINGS.append({
    "id": "clock", "chapter": 5, "spot": "tower", "icon": "🔔",
    "name": H("시계탑", "Clock tower"), "chapterName": H("while·break", "while / break"),
    "code": CLOCK,
    "ambient": [{"input": ["3"]}],
    "scenarios": [
        S("3시", "3 o'clock", "3시", "3:00", ["3"], dong(3)),
        S("1시", "1 o'clock", "1시", "1:00", ["1"], dong(1)),
        S("12시", "Noon", "12시", "12:00", ["12"], dong(12)),
        S("15시", "15:00", "15시", "15:00", ["15"], dong(3)),
        S("13시", "13:00", "13시", "13:00", ["13"], dong(1), hidden=True),
        S("23시", "23:00", "23시", "23:00", ["23"], dong(11), hidden=True),
    ],
    "bugs": [
        {"id": "no-update", "mc": "while-update", "find": "    count = count + 1\n", "replace": "",
         "symptom": H("종이 멈추지 않고 계속 울려요! 마을이 잠을 못 자요.", "The bell won't stop ringing! Nobody can sleep."),
         "hints": [H("while 조건 count < hour 는 언제 거짓이 될까요? count는 바뀌고 있나요?", "When does count < hour become false? Does count ever change?"),
                   H("한 번 울릴 때마다 count를 1씩 늘려야 해요.", "Increase count by 1 each time the bell rings.")],
         "wrongFixes": [{"note": "count 증가를 반복 밖에 둠", "code": CLOCK.replace("    count = count + 1\n", "").replace("print(\"rang\", count)", "count = count + 1\nprint(\"rang\", count)")}]},
        {"id": "le", "mc": "loop-off-by-one", "find": "while count < hour:", "replace": "while count <= hour:",
         "symptom": H("3시인데 종이 4번 울려요.", "At 3 o'clock it rings 4 times."),
         "hints": [H("count가 0, 1, 2, 3일 때 각각 울려요. 몇 번일까요?", "It rings at count 0, 1, 2, 3. How many is that?"),
                   H("0부터 시작하면 < hour 가 정확히 hour번이에요.", "Starting at 0, < hour is exactly hour times.")],
         "wrongFixes": [{"note": "count를 1부터 시작 → 마지막 'rang' 숫자가 하나 큼", "code": CLOCK.replace("count = 0", "count = 1").replace("while count < hour:", "while count <= hour:")}]},
        {"id": "dedent", "mc": "indent-scope", "find": "    count = count + 1\n", "replace": "count = count + 1\n",
         "symptom": H("종이 멈추지 않아요. 분명 count를 늘렸는데요?", "It never stops — but count is increased, isn't it?"),
         "hints": [H("반복이 한 번 돌 때마다 count가 바뀌나요? 반복에 속한 줄은 어디까지일까요?", "Does count change on every pass? Which lines belong to the loop?"),
                   H("반복할 줄은 while 아래로 들여 써야 해요.", "Lines that repeat must be indented under while.")],
         "wrongFixes": []},
        {"id": "direction", "mc": "while-meaning", "find": "while count < hour:", "replace": "while count > hour:",
         "symptom": H("시계탑이 조용해요. 종이 한 번도 안 울려요.", "The tower is silent. It never rings."),
         "hints": [H("처음에 count는 0이에요. 0 > 3 은 참일까요?", "count starts at 0. Is 0 > 3 true?"),
                   H("while 조건은 '계속할 조건'이에요. 울린 횟수가 시각보다 적은 동안 울려요.", "The condition says when to keep going: while count is less than hour.")],
         "wrongFixes": [{"note": "!= 로 바꿨지만 hour + 1까지 감", "find": "while count > hour:", "replace": "while count != hour + 1:"}]},
        {"id": "pm", "mc": "boundary-compare", "find": "if hour > 12:", "replace": "if hour >= 12:",
         "symptom": H("정오 12시에 종이 한 번도 안 울려요.", "At noon the bell doesn't ring at all."),
         "hints": [H("12시에 12를 빼면 몇 번 울릴까요?", "If you subtract 12 at noon, how many rings are left?"),
                   H("13시부터 빼야 하니 > 12 예요.", "Subtract only from 13 on: > 12.")],
         "wrongFixes": [{"note": "11보다 크면으로 바꿈 → 12시가 여전히 0번", "find": "if hour >= 12:", "replace": "if hour > 11:"}]},
    ],
    "requests": [
        {"id": "night", "mc": "break-condition",
         "title": H("밤에는 3번까지", "Quiet at night"),
         "brief": H("이웃들: \"밤 9시(21시)부터는 종을 3번까지만 울려 주세요. 낮에는 그대로요.\"", "Neighbours: \"From 21:00, ring at most 3 times. Daytime stays the same.\""),
         "starter": CLOCK.replace("hour = int(input())\n", "hour = int(input())\n# 의뢰: 21시 이후에는 3번 울리면 멈추게(break) 해 주세요\n"),
         "solution": CLOCK.replace("hour = int(input())\n", "hour = int(input())\nnight = hour >= 21\n").replace(
             "while count < hour:\n", "while count < hour:\n    if night and count == 3:\n        break\n"),
         "scenarios": [
             S("21시", "21:00", "21시", "21:00", ["21"], dong(3)),
             S("20시", "20:00", "20시", "20:00", ["20"], dong(8)),
             S("23시", "23:00", "23시", "23:00", ["23"], dong(3)),
             S("2시", "2:00", "2시", "2:00", ["2"], dong(2)),
             S("9시", "9:00", "아침 9시", "9:00 a.m.", ["9"], dong(9)),
             S("22시", "22:00", "22시", "22:00", ["22"], dong(3), hidden=True),
             S("11시", "11:00", "오전 11시", "11:00 a.m.", ["11"], dong(11), hidden=True)],
         "partials": [
             {"note": "12시간제로 바꾼 뒤에 밤인지 검사 → 21 이상은 절대 참이 안 됨", "code": CLOCK.replace("while count < hour:\n", "while count < hour:\n    if hour >= 21 and count == 3:\n        break\n")},
             {"note": "밤 조건 없이 3번에서 멈춤", "code": CLOCK.replace("while count < hour:\n", "while count < hour:\n    if count == 3:\n        break\n")},
             {"note": "12시간제로 바꾼 뒤 9 이상으로 검사 → 오전 9~11시도 멈춤", "code": CLOCK.replace("while count < hour:\n", "while count < hour:\n    if hour >= 9 and count == 3:\n        break\n")}],
         "hints": [H("hour는 중간에 12를 빼서 바뀌어요. 밤인지는 언제 알아 둬야 할까요?", "hour changes when 12 is subtracted. When must you note that it's night?"),
                   H("맨 처음에 night = hour >= 21 로 저장하고, 반복 안에서 night and count == 3 이면 break 해요.", "Save night = hour >= 21 first, then break when night and count == 3.")]},
    ],
})

# ---------------------------------------------------------------- 6. 버스 정류장
BUS = """# 버스 정류장: 줄 맨 앞부터 빈자리(seats)만큼 태운다
# line(줄 선 주민)과 late(막 도착한 주민)는 정류장 게시판에서 받아 온다
seats = int(input())
line.append(late)
riders = line[:seats]
waiting = line[seats:]
print("bus:", riders)
print("wait:", waiting)
"""
L3 = ["토리", "모모", "하루"]
def bus_out(riders, waiting):
    return f"bus: {riders!r}\nwait: {waiting!r}"
BUILDINGS.append({
    "id": "bus", "chapter": 6, "spot": "bus", "icon": "🚌",
    "name": H("버스 정류장", "Bus stop"), "chapterName": H("리스트", "Lists"),
    "code": BUS,
    "ambient": [{"input": ["2"], "vars": {"line": L3, "late": "나리"}}],
    "scenarios": [
        S("기사님", "Driver", "빈자리 2", "2 seats", ["2"], bus_out(["토리", "모모"], ["하루", "나리"]), vars={"line": L3, "late": "나리"}),
        S("기사님", "Driver", "빈자리 4", "4 seats", ["4"], bus_out(["토리", "모모", "하루", "나리"], []), vars={"line": L3, "late": "나리"}),
        S("기사님", "Driver", "빈자리 0", "0 seats", ["0"], bus_out([], ["토리", "모모", "하루", "나리"]), vars={"line": L3, "late": "나리"}),
        S("기사님", "Driver", "빈자리 1", "1 seat", ["1"], bus_out(["보리"], ["차차"]), vars={"line": ["보리"], "late": "차차"}),
        S("기사님", "Driver", "빈자리 3", "3 seats", ["3"], bus_out(["도도", "루루", "미미"], ["소소", "가가"]), vars={"line": ["도도", "루루", "미미", "소소"], "late": "가가"}, hidden=True),
    ],
    "bugs": [
        {"id": "index-1", "mc": "index-zero", "find": "riders = line[:seats]\nwaiting = line[seats:]",
         "replace": "riders = line[1:seats + 1]\nwaiting = line[seats + 1:]",
         "symptom": H("맨 앞에 서 있던 토리가 버스를 못 타고 사라졌어요!", "Tori, first in line, never boarded and vanished!"),
         "hints": [H("맨 앞 사람은 몇 번 칸에 있을까요?", "Which index holds the first person?"),
                   H("리스트 번호는 0부터예요. line[:seats]는 0번부터 seats개예요.", "Indexes start at 0. line[:seats] takes the first seats people.")],
         "wrongFixes": [{"note": "riders만 고치고 waiting은 그대로", "find": "riders = line[1:seats + 1]", "replace": "riders = line[:seats]"}]},
        {"id": "append-none", "mc": "append-returns-none", "find": "line.append(late)", "replace": "line = line.append(late)",
         "symptom": H("나리가 오자마자 줄 전체가 사라졌어요!", "When Nari arrived, the whole line vanished!"),
         "hints": [H("line.append(late)가 돌려주는 값은 무엇일까요? 그걸 line에 다시 넣으면?", "What does line.append(late) return? What if you store that in line?"),
                   H("append는 리스트를 직접 바꾸고 None을 돌려줘요. line = 없이 line.append(late)만 써요.", "append changes the list and returns None. Just write line.append(late).")],
         "wrongFixes": [{"note": "+ 로 붙이려 함 → 리스트 + 글자", "find": "line = line.append(late)", "replace": "line = line + late"}]},
        {"id": "insert-front", "mc": "append-vs-insert", "find": "line.append(late)", "replace": "line.insert(0, late)",
         "symptom": H("늦게 온 나리가 새치기해서 맨 앞에 섰어요!", "Nari arrived last but cut to the front!"),
         "hints": [H("insert(0, late)는 나리를 어디에 넣을까요?", "Where does insert(0, late) put Nari?"),
                   H("맨 뒤에 붙일 때는 append예요.", "append adds to the end.")],
         "wrongFixes": [{"note": "1번 자리에 넣음", "find": "line.insert(0, late)", "replace": "line.insert(1, late)"}]},
        {"id": "slice-gap", "mc": "slice-end", "find": "waiting = line[seats:]", "replace": "waiting = line[seats + 1:]",
         "symptom": H("버스가 떠나자 하루가 줄에서 사라졌어요.", "When the bus left, Haru disappeared from the line."),
         "hints": [H("line[:2]는 0, 1번이에요. 그럼 남은 사람은 몇 번부터일까요?", "line[:2] is indexes 0 and 1. Where do the remaining people start?"),
                   H("[:seats]와 [seats:]는 빈틈없이 나뉘어요.", "[:seats] and [seats:] split with no gap.")],
         "wrongFixes": [{"note": "seats - 1부터 → 한 명이 두 번", "find": "waiting = line[seats + 1:]", "replace": "waiting = line[seats - 1:]"}]},
        {"id": "plus-str", "mc": "list-plus", "find": "line.append(late)", "replace": "line = line + late",
         "symptom": H("나리를 줄에 세우려다 정류장 기계가 멈췄어요.", "The stop's machine crashed adding Nari to the line."),
         "hints": [H("리스트 + 글자는 될까요? 오류 메시지를 읽어 보세요.", "Can you + a list and a string? Read the error."),
                   H("+ 로 붙이려면 [late]처럼 리스트로 감싸요. append를 써도 돼요.", "Wrap it: line + [late]. Or use append.")],
         "wrongFixes": [{"note": "list(late) → 글자가 쪼개짐", "find": "line = line + late", "replace": "line = line + list(late)"}]},
    ],
    "requests": [
        {"id": "vip", "mc": "list-ops",
         "title": H("노약자 우선", "Priority rider"),
         "brief": H("기사님: \"priority(노약자 주민)를 줄 맨 앞에 세우고, 마지막 줄에 남은 사람 수를 'left N'으로 알려 주세요.\"", "Driver: \"Put priority at the very front, and print 'left N' with how many are still waiting.\""),
         "starter": BUS.replace("line.append(late)\n", "line.append(late)\n# priority(먼저 타야 할 주민)도 게시판에서 받아 온다 (input 아님)\n# 의뢰: priority를 줄 맨 앞에 세우고, 끝에 left 남은 사람 수 를 출력해 주세요\n"),
         "solution": BUS.replace("line.append(late)\n", "line.append(late)\nline.insert(0, priority)\n") + "print(\"left\", len(waiting))\n",
         "scenarios": [
             S("기사님", "Driver", "빈자리 2", "2 seats", ["2"], bus_out(["바다", "토리"], ["모모", "하루", "나리"]) + "\nleft 3", vars={"line": L3, "late": "나리", "priority": "바다"}),
             S("기사님", "Driver", "빈자리 5", "5 seats", ["5"], bus_out(["바다", "토리", "모모", "하루", "나리"], []) + "\nleft 0", vars={"line": L3, "late": "나리", "priority": "바다"}),
             S("기사님", "Driver", "빈자리 1", "1 seat", ["1"], bus_out(["별이"], ["보리", "차차"]) + "\nleft 2", vars={"line": ["보리"], "late": "차차", "priority": "별이"}),
             S("기사님", "Driver", "빈자리 2", "2 seats", ["2"], bus_out(["해님", "도도"], ["루루", "가가"]) + "\nleft 2", vars={"line": ["도도", "루루"], "late": "가가", "priority": "해님"}, hidden=True),
             S("기사님", "Driver", "빈자리 6", "6 seats", ["6"], bus_out(["해님", "도도", "루루", "가가"], []) + "\nleft 0", vars={"line": ["도도", "루루"], "late": "가가", "priority": "해님"}, hidden=True)],
         "partials": [{"note": "priority를 append → 맨 뒤", "code": BUS.replace("line.append(late)\n", "line.append(late)\nline.append(priority)\n") + "print(\"left\", len(waiting))\n"},
                      {"note": "남은 사람 대신 전체 줄 수", "code": BUS.replace("line.append(late)\n", "line.append(late)\nline.insert(0, priority)\n") + "print(\"left\", len(line))\n"},
                      {"note": "줄 길이 - 빈자리 → 자리가 남으면 음수", "code": BUS.replace("line.append(late)\n", "line.append(late)\nline.insert(0, priority)\n") + "print(\"left\", len(line) - seats)\n"}],
         "hints": [H("맨 앞에 넣는 메서드는 무엇이었죠? 남은 사람은 어느 리스트에 있나요?", "Which method puts someone at the front? Which list holds those left?"),
                   H("line.insert(0, priority)를 자르기 전에 하고, 끝에 print(\"left\", len(waiting))을 써요.", "insert(0, priority) before slicing, then print(\"left\", len(waiting)).")]},
    ],
})

# ---------------------------------------------------------------- 7. 잡화점
STORE = """# 잡화점: 손님이 물건 이름과 개수를 말하면 재고에서 판다
# stock(물건별 재고)은 창고 장부에서 받아 온다
item = input()
want = int(input())
have = stock.get(item, 0)
if have >= want:
    stock[item] = have - want
    print("sold", item, want)
else:
    print("sorry", item, have)
print(stock)
"""
STK = {"사과": 3, "빵": 0, "우유": 5}
def stk(**kw):
    d = dict(STK); d.update(kw); return repr(d)
BUILDINGS.append({
    "id": "store", "chapter": 7, "spot": "store", "icon": "🧺",
    "name": H("잡화점", "General store"), "chapterName": H("딕셔너리", "Dictionaries"),
    "code": STORE,
    "ambient": [{"input": ["사과", "2"], "vars": {"stock": STK}}],
    "scenarios": [
        S("토리", "Tori", "사과 2개", "2 apples", ["사과", "2"], "sold 사과 2\n" + stk(사과=1), vars={"stock": STK}),
        S("모모", "Momo", "빵 1개", "1 bread", ["빵", "1"], "sorry 빵 0\n" + stk(), vars={"stock": STK}),
        S("하루", "Haru", "연필 1개", "1 pencil", ["연필", "1"], "sorry 연필 0\n" + stk(), vars={"stock": STK}),
        S("보리", "Bori", "우유 5개", "5 milk", ["우유", "5"], "sold 우유 5\n" + stk(우유=0), vars={"stock": STK}),
        S("나리", "Nari", "사과 4개", "4 apples", ["사과", "4"], "sorry 사과 3\n" + stk(), vars={"stock": STK}, hidden=True),
        S("차차", "Chacha", "사과 3개", "3 apples", ["사과", "3"], "sold 사과 3\n" + stk(사과=0), vars={"stock": STK}, hidden=True),
    ],
    "bugs": [
        {"id": "bracket", "mc": "missing-key", "find": "have = stock.get(item, 0)", "replace": "have = stock[item]",
         "symptom": H("가게에 없는 연필을 찾자 계산대가 멈췄어요.", "Asking for a pencil the store doesn't carry crashed the till."),
         "hints": [H("장부에 연필이라는 키가 있나요? 없는 키를 [ ]로 꺼내면?", "Is pencil a key in the ledger? What happens reading a missing key with [ ]?"),
                   H("stock.get(item, 0)은 없을 때 0을 돌려줘요.", "stock.get(item, 0) returns 0 when it's missing.")],
         "wrongFixes": [{"note": "get(item)만 → None", "find": "have = stock[item]", "replace": "have = stock.get(item)"}]},
        {"id": "literal", "mc": "key-literal", "find": "stock[item] = have - want", "replace": "stock[\"item\"] = have - want",
         "symptom": H("장부에 'item'이라는 이상한 물건이 생겼어요.", "A strange product called 'item' appeared in the ledger."),
         "hints": [H("장부 출력을 보세요. 어떤 키가 새로 생겼나요?", "Look at the printed ledger. Which key is new?"),
                   H("변수 item에 든 이름을 키로 쓰려면 따옴표를 빼요.", "Drop the quotes to use the name stored in item.")],
         "wrongFixes": []},
        {"id": "no-store", "mc": "update-dict", "find": "stock[item] = have - want", "replace": "have = have - want",
         "symptom": H("사과를 팔았는데 장부의 사과 개수가 그대로예요.", "Apples were sold but the ledger didn't change."),
         "hints": [H("have = have - want 는 무엇을 바꾸나요? 장부(stock)도 바뀔까요?", "What does have = have - want change? Does stock change too?"),
                   H("장부를 바꾸려면 stock[item] = … 으로 다시 적어요.", "To change the ledger, assign stock[item] = ….")],
         "wrongFixes": [{"note": "장부에 want를 적음", "find": "have = have - want", "replace": "stock[item] = want"}]},
        {"id": "get-none", "mc": "get-default", "find": "stock.get(item, 0)", "replace": "stock.get(item)",
         "symptom": H("연필을 찾는 손님에게 계산대가 오류를 냈어요.", "The till errored for a pencil customer."),
         "hints": [H("장부에 없는 물건이면 get(item)은 무엇을 돌려줄까요?", "What does get(item) return for something not in the ledger?"),
                   H("get(item, 0)처럼 없을 때 쓸 기본값을 숫자로 줘요.", "Give a numeric default: get(item, 0).")],
         "wrongFixes": [{"note": "기본값을 글자 \"0\"으로", "find": "stock.get(item)", "replace": "stock.get(item, \"0\")"}]},
        {"id": "gt", "mc": "boundary-compare", "find": "if have >= want:", "replace": "if have > want:",
         "symptom": H("우유 5개가 있는데 5개를 달라니까 없대요.", "There are 5 milks, but asking for 5 says sorry."),
         "hints": [H("재고와 원하는 개수가 똑같을 때도 팔 수 있어야 해요.", "When stock equals the request, you can still sell."),
                   H("같아도 되면 >= 예요.", "If equal is fine, use >=.")],
         "wrongFixes": [{"note": "원하는 개수에 1을 더해 비교", "find": "if have > want:", "replace": "if have > want + 1:"},
                        {"note": "보이는 우유 5개만 따로 처리", "find": "if have > want:", "replace": "if have > want or have == 5:"}]},
    ],
    "requests": [
        {"id": "restock", "mc": "dict-accumulate",
         "title": H("입고 장부", "Restock"),
         "brief": H("창고지기: \"새 물건이 들어오면 장부에 더해 주세요. 처음 보는 물건이면 새로 적고요!\"", "Keeper: \"Add deliveries to the ledger. New products get a new line!\""),
         "starter": "# 잡화점 입고: 물건 이름과 들어온 개수(qty)를 받아 장부(stock)에 더한다\nitem = input()\nqty = int(input())\n# 의뢰: stock에 qty만큼 더해 주세요. 장부에 없던 물건이면 새로 적어 주세요\nprint(stock)\n",
         "solution": "# 잡화점 입고: 물건 이름과 들어온 개수(qty)를 받아 장부(stock)에 더한다\nitem = input()\nqty = int(input())\nstock[item] = stock.get(item, 0) + qty\nprint(stock)\n",
         "scenarios": [
             S("배달부", "Courier", "빵 4개", "4 bread", ["빵", "4"], stk(빵=4), vars={"stock": STK}),
             S("배달부", "Courier", "사과 2개", "2 apples", ["사과", "2"], stk(사과=5), vars={"stock": STK}),
             S("배달부", "Courier", "연필 7개", "7 pencils", ["연필", "7"], repr({**STK, "연필": 7}), vars={"stock": STK}),
             S("배달부", "Courier", "우유 1개", "1 milk", ["우유", "1"], stk(우유=6), vars={"stock": STK}, hidden=True)],
         "partials": [{"note": "덮어쓰기 → 원래 개수가 사라짐", "code": "item = input()\nqty = int(input())\nstock[item] = qty\nprint(stock)\n"},
                      {"note": "[ ]로 꺼냄 → 새 물건에서 오류", "code": "item = input()\nqty = int(input())\nstock[item] = stock[item] + qty\nprint(stock)\n"}],
         "hints": [H("이미 있는 물건은 더하고, 없으면 0에서 시작하면 돼요. 어떤 메서드가 '없으면 기본값'을 줄까요?", "Add to existing ones; new ones start at 0. Which method gives a default?"),
                   H("stock[item] = stock.get(item, 0) + qty", "stock[item] = stock.get(item, 0) + qty")]},
    ],
})

# ---------------------------------------------------------------- 8. 간판 가게
SIGN = """# 간판 가게: 주문서 글자를 간판 글자로 다듬는다
text = input()
text = text.strip()
text = text.upper()
text = text.replace(" ", "-")
print(text)
print(len(text))
"""
BUILDINGS.append({
    "id": "sign", "chapter": 8, "spot": "sign", "icon": "🪧",
    "name": H("간판 가게", "Sign shop"), "chapterName": H("문자열 메서드", "String methods"),
    "code": SIGN,
    "ambient": [{"input": ["  bug ville  "]}],
    "scenarios": [
        S("빵집", "Bakery", "'  bug ville  '", "'  bug ville  '", ["  bug ville  "], "BUG-VILLE\n9"),
        S("카페", "Cafe", "'cafe'", "'cafe'", ["cafe"], "CAFE\n4"),
        S("서점", "Books", "' hello world'", "' hello world'", [" hello world"], "HELLO-WORLD\n11"),
        S("모모네", "Momo's", "'Mo Mo '", "'Mo Mo '", ["Mo Mo "], "MO-MO\n5"),
        S("꽃집", "Florist", "'a b c'", "'a b c'", ["a b c "], "A-B-C\n5", hidden=True),
    ],
    "bugs": [
        {"id": "immutable", "mc": "str-immutable", "find": "text = text.upper()", "replace": "text.upper()",
         "symptom": H("간판 글자가 대문자로 바뀌지 않았어요.", "The sign letters never turned uppercase."),
         "hints": [H("text.upper()를 실행한 뒤 text 안의 글자는 바뀌었을까요?", "After text.upper(), did text itself change?"),
                   H("문자열 메서드는 새 문자열을 돌려줘요. text = text.upper()처럼 다시 저장해요.", "String methods return a new string. Save it: text = text.upper().")],
         "wrongFixes": [{"note": "upper(text)처럼 씀", "find": "text.upper()", "replace": "text = upper(text)"}]},
        {"id": "order", "mc": "method-order", "find": "text = text.strip()\ntext = text.upper()\ntext = text.replace(\" \", \"-\")",
         "replace": "text = text.replace(\" \", \"-\")\ntext = text.strip()\ntext = text.upper()",
         "symptom": H("간판 양 끝에 '--'가 붙어 나왔어요.", "The signs have '--' stuck on both ends."),
         "hints": [H("양 끝의 빈칸이 언제 사라지나요? 그 전에 무슨 일이 있었나요?", "When are the edge spaces removed? What happened before that?"),
                   H("strip()으로 끝 빈칸을 먼저 지우고 나서 replace 해요.", "strip() first, then replace.")],
         "wrongFixes": [{"note": "upper만 앞으로 옮김", "code": SIGN.replace("text = text.strip()\ntext = text.upper()\ntext = text.replace(\" \", \"-\")", "text = text.upper()\ntext = text.replace(\" \", \"-\")\ntext = text.strip()")}]},
        {"id": "replace-args", "mc": "replace-args", "find": "text.replace(\" \", \"-\")", "replace": "text.replace(\"-\", \" \")",
         "symptom": H("단어 사이가 -로 이어지지 않았어요.", "The words aren't joined with -."),
         "hints": [H("replace의 첫 번째 값은 '찾을 것', 두 번째는 '바꿀 것'이에요.", "replace takes (what to find, what to put)."),
                   H("빈칸을 찾아 -로 바꾸려면 replace(\" \", \"-\")예요.", "To turn spaces into -: replace(\" \", \"-\").")],
         "wrongFixes": []},
        {"id": "no-parens", "mc": "method-parens", "find": "text = text.upper()", "replace": "text = text.upper",
         "symptom": H("간판 기계가 이상한 오류를 내며 멈췄어요.", "The sign machine crashed with a strange error."),
         "hints": [H("메서드 이름만 쓰는 것과 ()를 붙이는 것은 무엇이 다를까요?", "What's the difference between a method's name and calling it with ()?"),
                   H("실행하려면 text.upper()처럼 괄호를 붙여요.", "Add parentheses to run it: text.upper().")],
         "wrongFixes": []},
        {"id": "lstrip", "mc": "strip-sides", "find": "text = text.strip()", "replace": "text = text.lstrip()",
         "symptom": H("간판 오른쪽 끝에 -가 매달려 있어요.", "A - dangles at the right end of the sign."),
         "hints": [H("왼쪽 빈칸은 사라졌는데 오른쪽은요?", "The left spaces are gone. What about the right?"),
                   H("양쪽을 모두 지우는 건 strip()이에요.", "strip() trims both sides.")],
         "wrongFixes": [{"note": "rstrip으로 바꿈 → 왼쪽이 남음", "find": "text.lstrip()", "replace": "text.rstrip()"}]},
    ],
    "requests": [
        {"id": "short", "mc": "slice-limit",
         "title": H("간판은 8칸까지", "Max 8 cells"),
         "brief": H("간판장이: \"간판은 최대 8칸이에요. 넘치면 앞 7글자에 '~'를 붙여 8칸으로 맞춰 주세요.\"", "Sign maker: \"Signs hold 8 cells. If longer, keep the first 7 and add '~'.\""),
         "starter": SIGN.replace("print(text)\n", "# 의뢰: 8칸이 넘으면 앞 7글자 + \"~\"로 줄여 주세요\nprint(text)\n"),
         "solution": SIGN.replace("print(text)\n", "if len(text) > 8:\n    text = text[:7] + \"~\"\nprint(text)\n"),
         "scenarios": [
             S("빵집", "Bakery", "'bug ville'", "'bug ville'", ["bug ville"], "BUG-VIL~\n8"),
             S("카페", "Cafe", "'cafe'", "'cafe'", ["cafe"], "CAFE\n4"),
             S("문구점", "Stationer", "'abcdefgh'", "'abcdefgh'", ["abcdefgh"], "ABCDEFGH\n8"),
             S("서점", "Books", "'hello world'", "'hello world'", ["hello world"], "HELLO-W~\n8"),
             S("약국", "Pharmacy", "'abcdefghi'", "'abcdefghi'", ["abcdefghi"], "ABCDEFG~\n8", hidden=True),
             S("꽃집", "Florist", "'  abcdefgh  '", "'  abcdefgh  '", ["  abcdefgh  "], "ABCDEFGH\n8", hidden=True)],
         "partials": [{"note": "앞 8글자 + ~ → 9칸", "code": SIGN.replace("print(text)\n", "if len(text) > 8:\n    text = text[:8] + \"~\"\nprint(text)\n")},
                      {"note": ">= 8 → 딱 8칸도 줄여 버림", "code": SIGN.replace("print(text)\n", "if len(text) >= 8:\n    text = text[:7] + \"~\"\nprint(text)\n")},
                      {"note": "strip 전에 길이를 잘라 버림", "code": SIGN.replace("text = input()\n", "text = input()\nif len(text) > 8:\n    text = text[:7] + \"~\"\n")}],
         "hints": [H("text[:7]은 몇 글자일까요? 딱 8칸인 간판은 줄여야 할까요?", "How many characters is text[:7]? Should an exactly-8 sign be shortened?"),
                   H("if len(text) > 8: 일 때 text = text[:7] + \"~\"", "if len(text) > 8: text = text[:7] + \"~\"")]},
    ],
})

# ---------------------------------------------------------------- 9. 다리
BRIDGE = """# 다리 관리소: 수레가 다리를 건너도 되는지 판단한다 (한도 100kg)
def total_weight(cart, load):
    return cart + load

def can_cross(weight, limit):
    if weight <= limit:
        return True
    return False

cart = int(input())
load = int(input())
w = total_weight(cart, load)
if can_cross(w, 100):
    print("cross", w)
else:
    print("stop", w)
"""
BUILDINGS.append({
    "id": "bridge", "chapter": 9, "spot": "bridge", "icon": "🌉",
    "name": H("다리 관리소", "Bridge office"), "chapterName": H("함수", "Functions"),
    "code": BRIDGE,
    "ambient": [{"input": ["30", "50"]}],
    "scenarios": [
        S("토리 수레", "Tori's cart", "수레 30 · 짐 50", "cart 30 · load 50", ["30", "50"], "cross 80"),
        S("모모 수레", "Momo's cart", "수레 60 · 짐 50", "cart 60 · load 50", ["60", "50"], "stop 110"),
        S("보리 수레", "Bori's cart", "수레 40 · 짐 60", "cart 40 · load 60", ["40", "60"], "cross 100"),
        S("하루 수레", "Haru's cart", "수레 100 · 짐 1", "cart 100 · load 1", ["100", "1"], "stop 101"),
        S("나리 수레", "Nari's cart", "수레 10 · 짐 0", "cart 10 · load 0", ["10", "0"], "cross 10", hidden=True),
    ],
    "bugs": [
        {"id": "print-return", "mc": "print-vs-return", "find": "    return cart + load", "replace": "    print(cart + load)",
         "symptom": H("무게판에 숫자는 떴는데, 관리소가 그 숫자를 못 받아서 멈췄어요.", "The scale shows a number, but the office can't use it and crashes."),
         "hints": [H("total_weight를 부른 곳(w = …)에는 어떤 값이 들어올까요?", "What value lands in w = total_weight(...)?"),
                   H("print는 보여 주기만 해요. 값을 돌려주려면 return을 써요.", "print only shows. Use return to give the value back.")],
         "wrongFixes": [{"note": "print 다음에 return 없이 계산만", "find": "    print(cart + load)", "replace": "    print(cart + load)\n    cart + load"}]},
        {"id": "no-return", "mc": "missing-return", "find": "    return cart + load", "replace": "    cart + load",
         "symptom": H("수레가 오자 다리 관리소가 None이라며 멈췄어요.", "The office froze, saying None, when a cart came."),
         "hints": [H("total_weight 함수는 계산한 값을 어떻게 돌려주나요?", "How does total_weight hand back its result?"),
                   H("계산 앞에 return을 붙여요.", "Put return in front of the calculation.")],
         "wrongFixes": [{"note": "결과를 변수에만 저장", "find": "    cart + load", "replace": "    result = cart + load"}]},
        {"id": "arg-order", "mc": "arg-order", "find": "can_cross(w, 100)", "replace": "can_cross(100, w)",
         "symptom": H("가벼운 수레는 막고, 무거운 수레는 건너보내요! 다리가 위험해요.", "It stops light carts and lets heavy ones cross! Danger!"),
         "hints": [H("can_cross(weight, limit)에서 첫 번째 자리는 무엇이죠? 지금 무엇이 들어가나요?", "In can_cross(weight, limit), what's the first slot? What are you passing?"),
                   H("인자는 정의한 순서대로 들어가요. can_cross(w, 100)이에요.", "Arguments fill parameters in order: can_cross(w, 100).")],
         "wrongFixes": [{"note": "호출은 두고 비교만 뒤집음 → 딱 100kg에서 틀림", "find": "    if weight <= limit:", "replace": "    if weight > limit:"}]},
        {"id": "scope", "mc": "local-scope", "find": "print(\"cross\", w)", "replace": "print(\"cross\", weight)",
         "symptom": H("수레가 건너가려는 순간 관리소가 '그런 이름 없음'이라며 멈췄어요.", "As the cart started across, the office said 'no such name'."),
         "hints": [H("weight라는 이름은 어디에서 만들어졌나요? 함수 밖에서도 있을까요?", "Where was weight created? Does it exist outside the function?"),
                   H("함수 밖에서는 무게를 담은 변수 w를 써요.", "Outside, use w, which holds the weight.")],
         "wrongFixes": [{"note": "limit을 출력", "find": "print(\"cross\", weight)", "replace": "print(\"cross\", limit)"}]},
        {"id": "lt", "mc": "boundary-compare", "find": "    if weight <= limit:", "replace": "    if weight < limit:",
         "symptom": H("딱 100kg인 수레를 막아 버렸어요. 한도까지는 괜찮은데요.", "It stopped a cart of exactly 100kg — that's allowed!"),
         "hints": [H("한도 100kg '까지' 건널 수 있어요. 100 < 100 은?", "Up to 100 is fine. Is 100 < 100 true?"),
                   H("같아도 되면 <= 예요.", "If equal is fine, use <=.")],
         "wrongFixes": [{"note": "한도를 110으로 넉넉히 늘림 → 101kg 수레도 통과", "find": "can_cross(w, 100)", "replace": "can_cross(w, 110)"}]},
    ],
    "requests": [
        {"id": "toll", "mc": "write-function",
         "title": H("통행료 함수", "Toll function"),
         "brief": H("관리소장: \"toll(weight) 함수를 완성해 주세요. 50kg까지는 무료, 넘으면 (무게-50)×10원이에요.\"", "Manager: \"Finish toll(weight): free up to 50kg, otherwise (weight-50)×10.\""),
         "starter": BRIDGE.replace("cart = int(input())", "def toll(weight):\n    # 의뢰: 통행료를 계산해서 return 해 주세요\n    pass\n\ncart = int(input())").replace(
             "    print(\"cross\", w)\n", "    print(\"cross\", w)\n    print(\"toll\", toll(w))\n"),
         "solution": BRIDGE.replace("cart = int(input())", "def toll(weight):\n    if weight <= 50:\n        return 0\n    return (weight - 50) * 10\n\ncart = int(input())").replace(
             "    print(\"cross\", w)\n", "    print(\"cross\", w)\n    print(\"toll\", toll(w))\n"),
         "scenarios": [
             S("토리 수레", "Tori's cart", "수레 30 · 짐 50", "cart 30 · load 50", ["30", "50"], "cross 80\ntoll 300"),
             S("모모 수레", "Momo's cart", "수레 20 · 짐 30", "cart 20 · load 30", ["20", "30"], "cross 50\ntoll 0"),
             S("하루 수레", "Haru's cart", "수레 10 · 짐 20", "cart 10 · load 20", ["10", "20"], "cross 30\ntoll 0"),
             S("보리 수레", "Bori's cart", "수레 60 · 짐 50", "cart 60 · load 50", ["60", "50"], "stop 110"),
             S("나리 수레", "Nari's cart", "수레 26 · 짐 25", "cart 26 · load 25", ["26", "25"], "cross 51\ntoll 10", hidden=True)],
         "partials": [
             {"note": "print로만 보여 줌 → toll None", "find": "    # 의뢰: 통행료를 계산해서 return 해 주세요\n    pass", "replace": "    if weight <= 50:\n        print(0)\n    else:\n        print((weight - 50) * 10)", "base": "starter"},
             {"note": "무료 구간을 빼먹음", "find": "    # 의뢰: 통행료를 계산해서 return 해 주세요\n    pass", "replace": "    return weight * 10", "base": "starter"},
             {"note": "50 미만만 무료가 아닌 (무게-50)을 그대로 → 음수 요금", "find": "    # 의뢰: 통행료를 계산해서 return 해 주세요\n    pass", "replace": "    return (weight - 50) * 10", "base": "starter"}],
         "hints": [H("50kg 이하일 때와 넘을 때, 두 경우에 각각 무엇을 return할까요?", "What should it return up to 50kg, and above?"),
                   H("if weight <= 50: return 0, 그 밖에는 return (weight - 50) * 10", "if weight <= 50: return 0; otherwise return (weight - 50) * 10")]},
    ],
})
