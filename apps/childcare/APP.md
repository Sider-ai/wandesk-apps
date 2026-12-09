# 托育管理（childcare）

托育/幼教机构管理应用，管理学生档案、班级、教职工与每日考勤签到。通过 `desktop_app_run(app_id="childcare", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回学生（`children`）、班级（`rooms`）、教职工（`staff`）与考勤（`attendance`）。
- `app.getState()`：获取完整托育状态对象。
- `app.store`：完整 Store 实例（支持增删改与云端同步）。
