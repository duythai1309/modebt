import { useCallback } from "react";

import { router } from "expo-router";
import { T, Card, Btn, H } from "./ui";
import { Nav, Fold, useResource } from "./r3";
import { useLedger } from "../lib/state";
import { api } from "../lib/client";
import { formatVnd } from "../lib/format";
export function R3Home() {
  const { data, canWrite, setScan } = useLedger();
  const load = useResource(
    useCallback(async () => {
      const [cash, incoming, weekly] = await Promise.all([
        api.getCash(),
        api.getIncoming(),
        api.getWeekly(),
      ]);
      return { cash, incoming, weekly };
    }, []),
    data,
  );
  return (
    <>
      <H>Công cụ cửa hàng</H>
      <Card>
        <Nav
          label={`Ngăn kéo ảo · ${load.value ? formatVnd(load.value.cash.total) : "Tiền đang có"}`}
          path="/drawer"
        />
        <Nav label="Hỏi trước khi nhập hàng" path="/ask" />
        {canWrite && (
          <Fold label="Chụp sổ hoặc hóa đơn">
            <Btn
              tone="outline"
              onPress={() => {
                setScan(null);
                router.push("/scan-book");
              }}
            >
              Chụp sổ cũ
            </Btn>
            <Btn
              tone="outline"
              onPress={() => {
                setScan(null);
                router.push("/scan-invoice");
              }}
            >
              Chụp hóa đơn
            </Btn>
          </Fold>
        )}
        <Fold label="Xem thêm trong sổ">
          <Nav label="Đối chiếu tiền về" path="/incoming" />
          <Nav label="Lời lỗ tháng" path="/profit" />
          <Nav label="Lịch trả nhà cung cấp" path="/due-alerts" />
          <Nav label="Tóm tắt tuần" path="/weekly" />
          <Nav label="Người dùng chung" path="/family" />
          <Nav label="Vào sổ bằng mã mời" path="/join" />
        </Fold>
      </Card>
      {load.value && (
        <>
          <H>Tiền về chờ gạch sổ</H>
          <Card>
            <T>{load.value.incoming.length} khoản chờ đối chiếu</T>
            <Nav label="Đối chiếu tiền về" path="/incoming" />
          </Card>
          <H>Tóm tắt tuần</H>
          <Card>
            <T>
              {formatVnd(
                load.value.weekly.collectFirst.reduce(
                  (s, c) => s + c.balance,
                  0,
                ),
              )}{" "}
              nên thu trước
            </T>
            <Nav label="Xem tóm tắt tuần" path="/weekly" />
          </Card>
        </>
      )}
    </>
  );
}
