<template>
  <div class="center">
    <div class="panel">
      <h1>{{ $route.path === '/error' ? '화면을 열지 못했어요' : '페이지를 찾지 못했어요' }}</h1>
      <RouterLink to="/">처음으로 돌아가기</RouterLink>
    </div>
  </div>
</template>
