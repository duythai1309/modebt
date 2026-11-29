import { useEffect, useState, useRef } from "react";
import { router } from "expo-router";
import {
  Page,
  Title,
  Card,
  T,
  Btn,
  Field,
  ErrorNote,
  H,
} from "../../components/ui";
import { Hero, AiNote, Cashflow, BUY_QUESTION } from "../../components/r3";
import { useLedger } from "../../lib/state";
import { api, MOCK } from "../../lib/client";
import { formatVnd } from "../../lib/format";
export default function Ask() {
  const { buy, setBuy, canWrite, buyQuestion, setBuyQuestion } = useLedger();
  const sampled = useRef(Boolean(buy));
  const [question, setQuestion] = useState(buyQuestion);

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    if (MOCK && !buy && !sampled.current) {
      sampled.current = true;
      api
        .askBuy({ question: BUY_QUESTION })
        .then((r) => {
          if (live) setBuy(r);
        })
        .catch((e) => {
          if (live) setError(e instanceof Error ? e.message : "Chưa có gợi ý.");
        });
    }
    return () => {
      live = false;
    };
  }, [buy, setBuy]);
  async function ask() {
    setBusy(true);
    setError("");
    try {
      const r = await api.askBuy({ question: question.trim() });
      setBuy(r);
      setBuyQuestion(question.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa phân tích được câu hỏi.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <Title title="Hỏi trước khi nhập hàng" />
      {buy && (
        <>
          <T weight="bold" style={{ marginBottom: 16 }}>
            “{buyQuestion}”
          </T>
          <Hero label="Ước tính theo sổ hôm nay" value={buy.headline} />
          <Card>
            <T weight="bold" style={{ fontSize: 20 }}>
              Ba số cần nhìn
            </T>
            {buy.reasons.map((r, i) => (
              <T
                key={i}
                style={{
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderColor: "#E5D8DF",
                }}
              >
                {r}
              </T>
            ))}
            <AiNote />
          </Card>
          <H>Chia làm hai đợt</H>
          <Card>
            <T>
              Ước tính khoản nhập trước:{" "}
              {buy.suggestedAmount === null
                ? "Cần bổ sung số tiền"
                : formatVnd(buy.suggestedAmount)}
              . Kiểm tra tiền thực có và lịch trả trước khi quyết định.
            </T>
            <Btn tone="link" onPress={() => setBuy(null)}>
              Từ chối gợi ý · Hỏi lại
            </Btn>
          </Card>
        </>
      )}
      <H>Bạn muốn nhập gì?</H>
      <Card>
        <Field
          label="Câu hỏi"
          value={question}
          onChangeText={setQuestion}
          multiline
          maxLength={300}
        />
        <ErrorNote text={error} />
        <Btn disabled={busy || !question.trim()} onPress={() => void ask()}>
          {busy ? "Đang phân tích…" : "Hỏi Modebt"}
        </Btn>
        {canWrite && (
          <Btn
            tone="outline"
            onPress={() =>
              router.push({ pathname: "/listening", params: { mode: "ask" } })
            }
          >
            Hỏi bằng giọng nói
          </Btn>
        )}
        <T>
          Đây là gợi ý theo số liệu trong sổ, không phải quyết định thay bạn.
        </T>
      </Card>
      {buy && (
        <>
          <H>Dòng tiền sắp tới</H>
          <Cashflow days={buy.cashflow} />
          {buy.paylaterSuggested && (
            <Btn tone="outline" onPress={() => router.push("/paylater")}>
              Cân nhắc trả sau
            </Btn>
          )}
        </>
      )}
    </Page>
  );
}
