<template>
  <div class="celebrate" aria-hidden="true">
    <i
      v-for="n in 18"
      :key="n"
      :style="{ left: ((n * 37) % 100) + '%', animationDelay: (n % 6) * 0.18 + 's' }"
      >{{ ['🌟', '💛', '🌱'][n % 3] }}</i
    >
  </div>
</template>
<style scoped>
.celebrate {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 2;
}
i {
  position: absolute;
  top: -40px;
  font-size: 28px;
  font-style: normal;
  animation: fall 2.6s ease-in both;
}
@keyframes fall {
  to {
    transform: translateY(110dvh) rotate(300deg);
    opacity: 0.2;
  }
}
</style>
