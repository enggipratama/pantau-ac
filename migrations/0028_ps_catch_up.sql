-- Expand only. Retain the original scheduled milestone and date; record a
-- different, explicitly verified higher-tier actual service separately.
alter table ps_service_plans
  add column if not exists actual_target_hm integer,
  add column if not exists catch_up_reason text not null default '';

alter table ps_service_plans add constraint ps_service_catch_up_check
  check ((actual_target_hm is null and catch_up_reason = '')
    or (actual_target_hm is not null
      and kind = 'service' and state in ('pending','verified')
      and actual_target_hm > milestone_hm
      and actual_target_hm <= 999999750
      and actual_target_hm % 250 = 0
      and actual_hm >= actual_target_hm
      and char_length(btrim(catch_up_reason)) >= 3));
