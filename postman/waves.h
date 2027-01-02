// 挥手怎么算「想他了」。只管数，不碰戒指，好单独测（waves_test.cpp）。
// 戒指把连着的一阵挥手报一下，两下之间最少隔三秒。
//   一阵、顿一下、又一阵、停住 → 正好报来两下就没了，算。
//   刷牙、炒菜、走路 → 一下接一下停不住，不算。零零散散的单下，不算。
#pragma once
#include <stdint.h>
#ifndef WAVE_REST_MIN
#define WAVE_REST_MIN 10   // 应过一回，歇几分钟再应。想改写在 secrets.h 里
#endif
struct Waves {
  static const uint32_t NEAR = 6000, FRESH = 20000, STILL = 5000, COOL = WAVE_REST_MIN * 60000UL;   // 两下离得近；手闲够二十秒才算重新来（手上忙着的时候老有停一停的空当）；停住多久才信；应过一回，歇一阵再应，默认十分钟（不然手上活一多，它吵个不停）
  volatile uint32_t last = 0; volatile int run = 0; volatile bool close = true, any = false; uint32_t told = 0; bool once = false;
  void seen(uint32_t t) { uint32_t gap = t - last; if (!any || gap > FRESH) { run = 1; close = true; } else { run = run + 1; if (gap > NEAR) close = false; } last = t; any = true; }
  bool ready(uint32_t t) { if (!close || run != 2 || (int32_t)(t - last) < (int32_t)STILL) return false; run = 100;
    if (once && t - told < COOL) return false;   // 歇着的时候来的这一回丢掉，不攒着等到点再报
    told = t; once = true; return true; }
};
